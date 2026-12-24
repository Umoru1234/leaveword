// Checks the bridge preloads on the three account sites. No network.
// Run from the leaveword folder:  node --test "tools/tests/*.test.mjs"
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { BridgePreload } from "../bridge-preload.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PARTNERS = ["fernhill-bank", "postwell-mail", "lumen-photos"];

// The module and manifest addresses a bridge page preloads, relative to the site folder.
function preloaded(site) {
  const html = readFileSync(path.join(site, "bridge", "action-bridge.html"), "utf8");
  return [...html.matchAll(/<link rel="(?:module)?preload" href="([^"]+)"/g)].map((m) => path.posix.join("bridge", m[1]));
}

for (const name of PARTNERS) {
  test(`${name}: the bridge page names every file it loads, so they come at once`, () => {
    const site = path.join(ROOT, "sites", name);
    const listed = new Set(preloaded(site));
    assert.ok(listed.has("bridge/agent-manifest.json"));
    assert.ok(listed.has("runtime/action-bridge.js"));
    assert.ok(listed.has("bridge/bridge-actions.js"), "The actions module the bridge imports later.");
    // Every static import of every listed module is listed too, so nothing waits on another.
    for (const rel of listed) {
      if (!rel.endsWith(".js")) continue;
      for (const spec of BridgePreload.importsOf(readFileSync(path.join(site, rel), "utf8"))) {
        const target = path.posix.join(path.posix.dirname(rel), spec);
        assert.ok(listed.has(target), `${rel} imports ${target}, which is not preloaded.`);
      }
    }
  });
}

test("imports are found in all their forms, and only relative ones", () => {
  const text = [
    'import { a } from "./a.js";',
    "import b, { c } from '../b.js';",
    'export { d } from "./d.js";',
    'import "./side.js";',
    'import x from "https://cdn.example/x.js";',
    'const later = await import("./dynamic.js");',
    '// import nothing from "./comment"',
  ].join("\n");
  assert.deepEqual(BridgePreload.importsOf(text), ["./a.js", "../b.js", "./d.js", "./side.js"]);
});

test("running it again replaces its links instead of adding more", (t) => {
  const site = mkdtempSync(path.join(tmpdir(), "bridge-preload-"));
  t.after(() => rmSync(site, { recursive: true, force: true }));
  cpSync(path.join(ROOT, "sites", "fernhill-bank"), site, { recursive: true });
  const once = BridgePreload.apply(site);
  const html = readFileSync(path.join(site, "bridge", "action-bridge.html"), "utf8");
  assert.equal(BridgePreload.apply(site), once);
  assert.equal(readFileSync(path.join(site, "bridge", "action-bridge.html"), "utf8"), html);
  assert.equal(html.split(BridgePreload.START).length, 2);
  // The page's own script still loads, after the links.
  assert.ok(html.indexOf(BridgePreload.END) < html.indexOf('<script type="module" src="../runtime/action-bridge.js">'));
});

test("the live manifest skips Cloudflare's redirect; the local one keeps the .html address", (t) => {
  const site = mkdtempSync(path.join(tmpdir(), "bridge-live-"));
  t.after(() => rmSync(site, { recursive: true, force: true }));
  cpSync(path.join(ROOT, "sites", "fernhill-bank"), site, { recursive: true });
  const local = JSON.parse(readFileSync(path.join(ROOT, "sites", "fernhill-bank", "agent-manifest.json"), "utf8"));
  assert.equal(local.actions.bridge, "./bridge/action-bridge.html");
  assert.equal(BridgePreload.liveAddress(site), true);
  const live = JSON.parse(readFileSync(path.join(site, "agent-manifest.json"), "utf8"));
  assert.equal(live.actions.bridge, "./bridge/action-bridge");
  assert.deepEqual({ ...live, actions: { ...live.actions, bridge: local.actions.bridge } }, local, "Nothing else changes.");
  assert.equal(BridgePreload.liveAddress(site), false, "Once only.");
});
