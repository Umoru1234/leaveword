// Times Leave Word's "Watch the demo" replay in headless Chrome, over the DevTools
// protocol, with no packages. Each run loads the page, presses "Watch the demo", then
// presses each Allow and Open card and "Confirm this change" in each account site's
// window the moment it appears, and stops at "Replay finished". It records the time,
// the references recorded, the Claimdesk block, and every host the page and its windows
// reached. A person reading each card takes longer than these times.
//
// Usage, from the leaveword folder:
//   node tools/time-replay.mjs [page URL] [runs] [results.json]
//   node tools/time-replay.mjs https://leaveword.pages.dev/ 10 replay-live.json
// Needs Google Chrome (set CHROME to its path if it is not in the usual place) and, for
// a local page, the five local sites running (see the README).
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [url = "https://leaveword.pages.dev/", runsArg = "10", out = null] = process.argv.slice(2);
const RUNS = Number(runsArg);
const PORT = 9300 + Math.floor(Math.random() * 500);
const RUN_LIMIT_MS = 180_000;
const nap = (ms) => new Promise((r) => setTimeout(r, ms));

function chromePath() {
  const candidates = [
    process.env.CHROME,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].filter(Boolean);
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error("Chrome not found. Set CHROME to its path.");
  return found;
}

/** One DevTools connection: to a page, a window or the browser. */
class Target {
  constructor(info) { this.info = info; this.id = 0; this.waiting = new Map(); }

  async open() {
    this.ws = new WebSocket(this.info.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { this.ws.onopen = resolve; this.ws.onerror = reject; });
    this.ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id && this.waiting.has(d.id)) { this.waiting.get(d.id)(d); this.waiting.delete(d.id); }
    };
    return this;
  }

  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((r) => this.waiting.set(id, r));
  }

  /** Run an expression in the page as if the visitor did it, and return its value. */
  async eval(expression) {
    const r = await this.send("Runtime.evaluate", { expression, returnByValue: true, userGesture: true, awaitPromise: true });
    return r.result?.result?.value;
  }

  close() { try { this.ws.close(); } catch { /* already closed */ } }
}

async function devtools(path) {
  for (let i = 0; i < 50; i++) {
    try { return await (await fetch(`http://127.0.0.1:${PORT}${path}`)).json(); } catch { await nap(200); }
  }
  throw new Error("Chrome did not start.");
}

const PRESS_CARD = `(() => {
  const b = document.querySelector('[data-replay-choice="allow"],[data-replay-choice="open"]');
  if (!b) return null;
  const label = b.textContent; b.click(); return label;
})()`;
const PRESS_CONFIRM = `(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Confirm this change' && !x.disabled && x.offsetParent);
  if (!b) return null;
  b.click(); return location.host;
})()`;
const FINISHED = `(document.querySelector('#replay-log')?.textContent || '').includes('Replay finished')`;
const LOG = `[...document.querySelectorAll('#replay-log .replay-line')].map((l) => l.querySelector('.replay-who').textContent + ': ' + l.querySelector('p').textContent)`;
const HOSTS = `[...new Set(performance.getEntriesByType('resource').map((e) => new URL(e.name).host))]`;

async function oneRun(page, run) {
  await page.send("Page.navigate", { url });
  const loaded = Date.now();
  let shown = false;
  while (!shown && Date.now() - loaded < 60_000) {
    shown = await page.eval(`!!document.querySelector('#replay-start') && !document.querySelector('#replay-start').disabled && !document.querySelector('#reset').hidden`);
    if (!shown) await nap(100);
  }
  if (!shown) return { run, finished: false, error: "Watch the demo never appeared" };
  const buttonAfterMs = Date.now() - loaded;

  await page.eval(`document.querySelector('#replay-start').click()`);
  const start = Date.now();
  const presses = { watch: 1, cards: [], confirms: [] };
  const hosts = new Set();
  const windows = new Map();
  let finished = false;
  while (!finished && Date.now() - start < RUN_LIMIT_MS) {
    const card = await page.eval(PRESS_CARD);
    if (card) presses.cards.push(card);
    for (const t of await devtools("/json/list")) {
      try { if (t.url.startsWith("http")) hosts.add(new URL(t.url).host); } catch { /* not a URL */ }
      if (t.type === "page" && t.id !== page.info.id && !windows.has(t.id)) windows.set(t.id, await new Target(t).open());
    }
    for (const [id, win] of windows) {
      const host = await win.eval(PRESS_CONFIRM).catch(() => null);
      if (host) { presses.confirms.push(host); win.close(); windows.delete(id); }
    }
    finished = await page.eval(FINISHED);
    if (!finished) await nap(50);
  }
  const ms = Date.now() - start;
  for (const win of windows.values()) win.close();
  const log = (await page.eval(LOG)) || [];
  for (const h of (await page.eval(HOSTS)) || []) hosts.add(h);
  return {
    run,
    finished,
    seconds: Math.round(ms / 100) / 10,
    buttonAfterMs,
    presses: presses.watch + presses.cards.length + presses.confirms.length,
    referencesRecorded: log.filter((l) => /Leave Word checked it is the real reference/.test(l)).length,
    claimdeskBlocked: log.some((l) => /^Blocked: .*Claimdesk is not one of Maya's accounts/.test(l)),
    claimdeskReached: [...hosts].some((h) => /claimdesk|\[::1\]:8095/.test(h)),
    hosts: [...hosts].sort(),
    log,
  };
}

const profile = mkdtempSync(join(tmpdir(), "leaveword-replay-"));
const chrome = spawn(chromePath(), [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  "--disable-popup-blocking", "--no-first-run", "--no-default-browser-check", "--window-size=1280,900", "about:blank",
], { stdio: "ignore" });

const results = [];
try {
  await devtools("/json/version");
  const page = await new Target((await devtools("/json/list")).find((t) => t.type === "page")).open();
  await page.send("Page.enable");
  for (let run = 1; run <= RUNS; run++) {
    const r = await oneRun(page, run);
    results.push(r);
    console.log(`run ${run}: ${r.finished ? `finished in ${r.seconds} s` : `did not finish (${r.error || "time limit"})`}, ${r.referencesRecorded ?? 0} references, Claimdesk ${r.claimdeskBlocked ? "blocked" : "NOT blocked"}${r.claimdeskReached ? ", Claimdesk REACHED" : ""}`);
  }
  page.close();
} finally {
  chrome.kill();
  await nap(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold it */ }
}

const done = results.filter((r) => r.finished);
const times = done.map((r) => r.seconds).sort((a, b) => a - b);
const median = times.length ? (times.length % 2 ? times[(times.length - 1) / 2] : (times[times.length / 2 - 1] + times[times.length / 2]) / 2) : null;
const summary = {
  url,
  measured: new Date().toISOString(),
  runs: results.length,
  finished: done.length,
  medianSeconds: median === null ? null : Math.round(median * 100) / 100,
  fastestSeconds: times[0] ?? null,
  slowestSeconds: times.at(-1) ?? null,
  allThreeReferences: results.filter((r) => r.referencesRecorded === 3).length,
  claimdeskBlocked: results.filter((r) => r.claimdeskBlocked).length,
  claimdeskReached: results.filter((r) => r.claimdeskReached).length,
  pressesPerRun: [...new Set(done.map((r) => r.presses))],
  hostsReached: [...new Set(results.flatMap((r) => r.hosts || []))].sort(),
  watchButtonAfterMs: results.map((r) => r.buttonAfterMs).filter(Number.isFinite).sort((a, b) => a - b),
};
console.log(JSON.stringify(summary, null, 2));
if (out) writeFileSync(out, JSON.stringify({ summary, results }, null, 2));
process.exit(done.length === results.length ? 0 : 1);
