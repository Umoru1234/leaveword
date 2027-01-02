// Checks the live copies for Cloudflare Pages: every local address is swapped, the five sites
// agree on each other's live addresses, each _headers names its real files, and no key
// is in them. Run from the leaveword folder: node --test "tools/tests/*.test.mjs"
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { ADDRESSES, SITES } from "../live-addresses.mjs";
import { buildLive, headersFor, toLive } from "../build-live.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const LIVE = path.join(ROOT, "dist", "live");
buildLive();

const read = (dir, file) => readFileSync(path.join(LIVE, dir, file), "utf8");
const json = (dir, file) => JSON.parse(read(dir, file));
const byDir = Object.fromEntries(SITES.map((s) => [s.dir, s]));

function files(dir) {
  const out = [];
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const full = path.join(d, name);
      if (statSync(full).isDirectory()) {
        if (name !== "runtime") walk(full);
      } else out.push(full);
    }
  };
  walk(path.join(LIVE, dir));
  return out;
}

test("the live addresses are Cloudflare Pages, one per site", () => {
  assert.equal(SITES.length, 5);
  for (const s of SITES) assert.match(s.live, /^https:\/\/[a-z0-9-]+\.pages\.dev$/);
  assert.equal(new Set(SITES.map((s) => s.live)).size, 5);
  assert.deepEqual(SITES.map((s) => s.project), ["leaveword", "fernhill-bank", "postwell-mail", "lumen-photos", "claimdesk"]);
  assert.equal(SITES.find((s) => s.dir === "claimdesk").live, "https://claimdesk-a0c.pages.dev");
  assert.equal(ADDRESSES.length, 5);
  // The deleted Netlify sites are gone from the table.
  assert.doesNotMatch(JSON.stringify(ADDRESSES), /netlify/i);
});

test("no local address is left in any live file, except README serve commands", () => {
  for (const s of SITES) {
    for (const file of files(s.dir)) {
      if (!/\.(js|mjs|json|hocon|html|css)$/.test(file)) continue;
      const text = readFileSync(file, "utf8");
      assert.doesNotMatch(text, /127\.0\.0\.1|localhost|\[::1\]|:809[1-5]\b/, `${path.relative(LIVE, file)} still has a local address.`);
      // Next of Kin is another team's live site. Any other Netlify address is one of ours, deleted.
      assert.doesNotMatch(text.replaceAll("next-of-kin-india.netlify.app", ""), /netlify\.app/, `${path.relative(LIVE, file)} points at a deleted Netlify site.`);
    }
  }
});

test("the sites in sites/ keep their local addresses", () => {
  const app = readFileSync(path.join(ROOT, "sites", "leaveword_agentified", "app.js"), "utf8");
  assert.ok(app.includes("http://localhost:8092/"));
  assert.ok(!app.includes("netlify.app") && !app.includes("pages.dev"));
});

const NEXT_OF_KIN = "https://next-of-kin-india.netlify.app";

test("Leave Word calls the three live partners and Next of Kin, and only them", () => {
  const manifest = json("leaveword_agentified", "agent-manifest.json");
  const partners = ["fernhill-bank", "postwell-mail", "lumen-photos"].map((d) => byDir[d]);
  assert.deepEqual(manifest.allowed_peers, [...partners.map((p) => p.live), NEXT_OF_KIN]);
  const network = json("leaveword_agentified", "leave_word.network.json");
  const front = network.tools.find((t) => t.name === "leave_word_assistant");
  assert.deepEqual(front.tools.filter((t) => t.startsWith("http")), [...partners.map((p) => `${p.live}/${p.network}`), `${NEXT_OF_KIN}/next_of_kin`]);
  assert.deepEqual(Object.keys(network.link_labels), [...partners.map((p) => `${p.live}/${p.network}`), `${NEXT_OF_KIN}/next_of_kin`]);
  const app = read("leaveword_agentified", "app.js");
  for (const p of partners) assert.ok(app.includes(`site: "${p.live}/"`), `${p.dir} site link`);
  assert.ok(app.includes(`host: "${new URL(byDir.claimdesk.live).host}"`), "Claimdesk's live host for the block note");
  assert.ok(!JSON.stringify(manifest).includes("claimdesk"), "Claimdesk must not be one of Leave Word's partners.");
});

test("each partner shares its actions only with live Leave Word", async () => {
  for (const dir of ["fernhill-bank", "postwell-mail", "lumen-photos"]) {
    const config = read(dir, "partner-config.js");
    assert.ok(config.includes(`"leaveWordOrigin": "${byDir.leaveword_agentified.live}"`), dir);
    const bridge = json(dir, "bridge/agent-manifest.json");
    assert.ok(bridge.actions.module.endsWith("bridge-actions.js"));
  }
});

test("Claimdesk calls live Leave Word", () => {
  const manifest = json("claimdesk", "agent-manifest.json");
  assert.deepEqual(manifest.allowed_peers, [byDir.leaveword_agentified.live]);
  const network = json("claimdesk", "claimdesk.network.json");
  const front = network.tools.find((t) => t.name === "claimdesk_assistant");
  assert.ok(front.tools.includes(`${byDir.leaveword_agentified.live}/leave_word`));
});

test("each _headers is the skill's, with the site's real file names", () => {
  for (const s of SITES) {
    const headers = read(s.dir, "_headers");
    assert.equal(headers, headersFor(s.network));
    for (const p of ["/agent-manifest.json", `/${s.network}.network.json`, "/links.json", "/agent-mcp.json", "/.well-known/nsdeploy.json", "/.well-known/nsdeploy-agent.json"]) {
      assert.ok(headers.includes(`${p}\n  Access-Control-Allow-Origin: *`), `${s.dir} ${p}`);
      assert.ok(existsSync(path.join(LIVE, s.dir, p)), `${s.dir} has no ${p}`);
    }
    assert.ok(headers.includes("/runtime/sandbox-worker.js\n  Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'"));
    assert.doesNotMatch(headers, /^\s*(X-Frame-Options|Content-Security-Policy: .*frame-ancestors)/m, "bridge/ must stay frameable");
  }
});

test("the live copies leave out tests and hold no key", () => {
  for (const s of SITES) {
    assert.ok(!existsSync(path.join(LIVE, s.dir, "tests")), `${s.dir} ships its tests`);
    for (const file of files(s.dir)) {
      if (!/\.(js|mjs|json|hocon|html|md)$/.test(file)) continue;
      assert.doesNotMatch(readFileSync(file, "utf8"), /sk-or-v1-[A-Za-z0-9]{8}|sk-ant-[A-Za-z0-9]|otk_[A-Za-z0-9]{12}|AIza[0-9A-Za-z_-]{30}/, path.relative(LIVE, file));
    }
  }
});

test("toLive swaps addresses with and without their scheme", () => {
  assert.equal(toLive("http://localhost:8093/postwell_mail"), "https://postwell-mail.pages.dev/postwell_mail");
  assert.equal(toLive('host: "[::1]:8095"'), 'host: "claimdesk-a0c.pages.dev"');
  assert.equal(toLive("http://127.0.0.1:8091"), "https://leaveword.pages.dev");
});

test("every page labels its chat for the check, preloads its runtime, and leaves room at the bottom", () => {
  for (const s of SITES) {
    assert.match(read(s.dir, "styles.css"), /scroll-padding-bottom: 160px/);
    const site = read(s.dir, "site.js");
    assert.ok(site.includes('["#ns-input", "input"]') && site.includes('["#ns-key", "key"]') && site.includes("AssistantMount.markChatForCheck();"), s.dir);
    assert.ok(!site.includes("holdEarlyMessages") && !read(s.dir, "styles.css").includes("lw-ready"), `${s.dir} still has an undone start-up fix.`);
    const html = read(s.dir, "index.html");
    const preloaded = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]);
    assert.ok(preloaded.length >= 30, `${s.dir} preloads only ${preloaded.length} files.`);
    for (const file of preloaded) assert.ok(existsSync(path.join(LIVE, s.dir, file)), `${s.dir} preloads a missing ${file}.`);
  }
});
