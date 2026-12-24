// Adds preload links to a site's bridge/action-bridge.html, after build_network.mjs has
// copied it there. Leave Word's own build step; the starter's page and runtime/ are
// otherwise unchanged.
//
// Why: Leave Word loads each account site's bridge in a hidden frame and gives it 10
// seconds to say it is ready (runtime/action-transport.js). Without preloads the page
// finds its files one import at a time: about 10 network round trips one after another.
// On a slow connection (1.5 to 4 seconds each) that took 11 to 38 seconds and the check
// of the death claim failed. With every file named up front, the browser asks for them
// all at once, so the page needs about 3 round trips.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export class BridgePreload {
  /** Marks the links this step adds, so running it again replaces them. */
  static START = "<!-- preloads: added by tools/bridge-preload.mjs -->";
  static END = "<!-- /preloads -->";

  /**
   * The relative module addresses a JavaScript file imports statically.
   *
   * :param text: The file's source.
   * :return: Each "./" or "../" address it imports or re-exports from.
   */
  static importsOf(text) {
    const found = [];
    const pattern = /(?:^|[\n;])\s*(?:import|export)\s+(?:[^"';]*?\sfrom\s*)?["'](\.{1,2}\/[^"']+)["']/g;
    for (const match of text.matchAll(pattern)) found.push(match[1]);
    return found;
  }

  /**
   * Every module reached from the given ones by static imports, in the order found.
   *
   * :param site: The site folder.
   * :param starts: Module paths relative to the site folder.
   * :return: Paths relative to the site folder, with "/" separators.
   */
  static graph(site, starts) {
    const seen = new Set();
    const queue = [...starts];
    while (queue.length) {
      const rel = path.posix.normalize(queue.shift());
      if (seen.has(rel)) continue;
      const file = path.join(site, rel);
      if (!existsSync(file)) continue;
      seen.add(rel);
      for (const spec of BridgePreload.importsOf(readFileSync(file, "utf8"))) {
        queue.push(path.posix.join(path.posix.dirname(rel), spec));
      }
    }
    return [...seen];
  }

  /**
   * The preload links for one site's bridge page.
   *
   * :param site: The site folder.
   * :return: The <link> lines, as the page in bridge/ addresses them.
   */
  static links(site) {
    const starts = ["runtime/action-bridge.js"];
    const manifestFile = path.join(site, "bridge", "agent-manifest.json");
    let hasManifest = false;
    if (existsSync(manifestFile)) {
      hasManifest = true;
      const module = JSON.parse(readFileSync(manifestFile, "utf8"))?.actions?.module;
      if (typeof module === "string" && module.startsWith("./")) starts.push(path.posix.join("bridge", module));
    }
    const lines = [];
    // The page fetches its manifest once its scripts have run; ask for it now.
    if (hasManifest) lines.push(`<link rel="preload" href="agent-manifest.json" as="fetch" crossorigin>`);
    for (const rel of BridgePreload.graph(site, starts)) {
      lines.push(`<link rel="modulepreload" href="${path.posix.relative("bridge", rel)}">`);
    }
    return lines;
  }

  /**
   * Point the site's manifest at the bridge address Cloudflare Pages serves. Pages
   * answers bridge/action-bridge.html with a 308 to bridge/action-bridge, one more round
   * trip inside the frame's 10 seconds. For the live copies only: the local server serves
   * the .html address and not the other.
   *
   * :param site: The live site folder.
   * :return: True when the manifest was changed.
   */
  static liveAddress(site) {
    const file = path.join(site, "agent-manifest.json");
    if (!existsSync(file)) return false;
    const manifest = JSON.parse(readFileSync(file, "utf8"));
    const bridge = manifest?.actions?.bridge;
    if (typeof bridge !== "string" || !bridge.endsWith("/action-bridge.html")) return false;
    manifest.actions.bridge = bridge.slice(0, -".html".length);
    writeFileSync(file, JSON.stringify(manifest, null, 2) + "\n");
    return true;
  }

  /**
   * Write the preload links into the site's bridge page, replacing any added before.
   *
   * :param site: The site folder.
   * :return: The number of links, or 0 when the site has no bridge page.
   */
  static apply(site) {
    const page = path.join(site, "bridge", "action-bridge.html");
    if (!existsSync(page)) return 0;
    let html = readFileSync(page, "utf8");
    const start = html.indexOf(BridgePreload.START);
    if (start >= 0) {
      const end = html.indexOf(BridgePreload.END, start);
      html = html.slice(0, start).trimEnd() + "\n" + html.slice(end + BridgePreload.END.length).replace(/^\s*\n/, "");
    }
    const links = BridgePreload.links(site);
    const block = ["    " + BridgePreload.START, ...links.map((l) => "    " + l), "    " + BridgePreload.END].join("\n");
    const anchor = html.indexOf("<script");
    if (anchor < 0) throw new Error(`${page} has no <script> to put the preloads before.`);
    const lineStart = html.lastIndexOf("\n", anchor) + 1;
    html = html.slice(0, lineStart) + block + "\n" + html.slice(lineStart);
    writeFileSync(page, html);
    return links.length;
  }
}
