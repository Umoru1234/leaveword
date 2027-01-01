// Makes the live copy of each of the five sites in dist/live/<site>, for Cloudflare Pages.
// Run from the leaveword folder:  node tools/build-live.mjs
//
// The folders in sites/ keep their local addresses, so local testing keeps working.
// Each copy here gets every local address swapped for the live one, its network built
// again with the starter's build_network.mjs, and the _headers file from the skill's
// "Static hosting" guide. Tests and the build marker are left out of the copy.
// Never edits starter/ or sites/.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SITES } from "./live-addresses.mjs";
import { BridgePreload } from "./bridge-preload.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "dist", "live");
const BUILD = path.join(ROOT, "starter", "skills", "agentify-website", "scripts", "build_network.mjs");
const TEXT = new Set([".js", ".mjs", ".json", ".hocon", ".html", ".md", ".css", ".txt"]);
const SKIP = new Set(["tests", ".built-by-build-partners"]);

// Each local address, written with and without its scheme, and its live one.
export function swaps(sites = SITES) {
  const list = [];
  for (const s of sites) {
    const localHost = new URL(s.local).host;
    const liveHost = new URL(s.live).host;
    list.push([s.local, s.live], [localHost, liveHost]);
  }
  return list;
}

export function toLive(text, sites = SITES) {
  let out = text;
  for (const [from, to] of swaps(sites)) out = out.split(from).join(to);
  return out;
}

function walk(dir, visit) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, visit);
    else visit(full);
  }
}

// The skill's "Static hosting" headers for one site, with its real file names, in the
// _headers format Cloudflare Pages reads: a path, then indented "Name: value" lines.
export function headersFor(network) {
  const open = ["/agent-manifest.json", `/${network}.network.json`, "/links.json", "/agent-mcp.json",
    "/.well-known/nsdeploy.json", "/.well-known/nsdeploy-agent.json"];
  return [
    "# From the agentify-website skill's references/bundle_and_hosting.md, \"Static hosting\".",
    "# Public files other agent sites read get CORS. The coded-tool worker gets its policy.",
    "# No X-Frame-Options or frame-ancestors anywhere: other sites load bridge/action-bridge.html in a frame.",
    ...open.flatMap((p) => [p, "  Access-Control-Allow-Origin: *"]),
    "/runtime/sandbox-worker.js",
    "  Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'",
    "",
  ].join("\n");
}

export function buildLive() {
  const sites = SITES;
  rmSync(OUT, { recursive: true, force: true });
  for (const s of sites) {
    const from = path.join(ROOT, "sites", s.dir);
    const to = path.join(OUT, s.dir);
    cpSync(from, to, { recursive: true, filter: (src) => !SKIP.has(path.basename(src)) });
    walk(to, (file) => {
      // The runtime is copied unchanged, as the skill says.
      if (file.includes(`${path.sep}runtime${path.sep}`)) return;
      if (!TEXT.has(path.extname(file))) return;
      const text = readFileSync(file, "utf8");
      const live = toLive(text, sites);
      if (live !== text) writeFileSync(file, live);
    });
    writeFileSync(path.join(to, "_headers"), headersFor(s.network));
    const hocon = path.join(to, `${s.network}.hocon`);
    const out = execFileSync(process.execPath, [BUILD, hocon, "--manifest", path.join(to, "agent-manifest.json")], { encoding: "utf8" });
    // build_network.mjs copies the bridge page afresh: add the account sites' preloads again.
    if (existsSync(path.join(from, ".built-by-build-partners"))) {
      BridgePreload.apply(to);
      BridgePreload.liveAddress(to);
    } else if (existsSync(path.join(to, "bridge", "bridge-actions.js"))) {
      // Leave Word's own bridge: name its files up front for the sites that call it.
      BridgePreload.apply(to);
    }
    const warnings = out.split("\n").filter((l) => /WARN|ERROR/.test(l) && !/works only on this machine/.test(l));
    console.log(`${s.project} (${s.live}): dist/live/${s.dir}${warnings.length ? "\n  " + warnings.join("\n  ") : ""}`);
  }
  return sites;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!existsSync(BUILD)) throw new Error("starter/ is missing: clone it first.");
  buildLive();
}
