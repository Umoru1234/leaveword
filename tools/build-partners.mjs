// Builds the three made-up partner sites (sites/fernhill-bank, sites/postwell-mail,
// sites/lumen-photos) from partners-src/, then builds each network with the starter's
// build_network.mjs. Run from the leaveword folder:  node tools/build-partners.mjs
// Never edits starter/: it only copies the runtime and the test stand-ins from it.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PARTNERS, LEAVE_WORD_ORIGIN } from "../partners-src/partners.mjs";
import { BridgePreload } from "./bridge-preload.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "partners-src");
const SKILL = path.join(ROOT, "starter", "skills", "agentify-website");
const MARK = ".built-by-build-partners";

const COPY = ["app.js", "records.js", "schemas.js", "reference.js", "site-actions.js", "site.js", "model-fallback.js",
  "bridge/bridge-actions.js", "bridge/wish-window.js", "tests/partner.test.mjs"];
const FILL = ["index.html", "styles.css"];
// The Leave Word partner kit's shared files, copied into each site's kit/ folder.
const KIT = path.join(ROOT, "kit");
const KIT_FILES = ["partner-kit.js", "schemas.js", "reference.js"];
const STUBS = ["stub_dialog.mjs", "stub_document.mjs", "stub_element.mjs", "stub_option.mjs", "scripted_model.mjs"];

function fill(text, p) {
  const map = {
    NAME: p.name, KIND: p.kind, TAGLINE: p.tagline, THINGS: p.things, COLOR: p.color, SOFT: p.soft,
    NETWORK: p.network, FRONT: p.front, ACCOUNT_REF: p.accountRef,
  };
  const out = text.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => {
    if (!(k in map)) throw new Error(`Unknown placeholder ${m}`);
    return map[k];
  });
  return out;
}

function manifest(p) {
  const m = JSON.parse(readFileSync(path.join(SKILL, "templates", "agent-manifest.json"), "utf8"));
  m.brand = `${p.name} Assistant`;
  Object.assign(m.networks[0], {
    name: p.network,
    front_man: p.front,
    hocon: `./${p.network}.network.json`,
    description: `Shows ${p.holder}'s ${p.kind} account record, checks a Leave Word death claim against it, and carries out one of Maya's wishes after you confirm on this site.`,
  });
  const hocon = readFileSync(path.join(SRC, "network.hocon"), "utf8");
  const queries = JSON.parse(/"sample_queries": (\[[\s\S]*?\])/.exec(fill(hocon, p))[1]);
  m.networks[0].sample_queries = queries;
  m.llm_router = { base_url: "https://openrouter.ai/api/v1", mock: false, byok_router: "https://openrouter.ai/api/v1" };
  m.peer_policy.note = "Calls no other sites. Shares two actions with Leave Word only, through its bridge.";
  Object.assign(m.agent_mcp, { protocol: "nsdeploy-agent-mcp/v1", network: p.network, front_man: p.front });
  m.theme.primary = p.color;
  m.linking.protocol = "nsdeploy-link/v1";
  m.linking.exports = [{ network: p.network, front_man: p.front, aliases: [p.network, p.front], url: p.network }];
  m.actions.agentTools = ["get_account", "check_death_claim", "carry_out_wish"];
  return JSON.stringify(m, null, 2) + "\n";
}

function readme(p) {
  return `# ${p.name} (fictional)

A fictional ${p.kind} site, created for Leave Word. Built by \`tools/build-partners.mjs\`
from \`partners-src/\`: change the source there and build again, not these files.

- Its own page shows Maya Lindqvist's account record and the death notice on file.
- Its own assistant can read the record, check a Leave Word death claim, and carry out
  one of Maya's wishes after the visitor confirms in this site's dialog.
- It shares two actions with Leave Word only (\`${LEAVE_WORD_ORIGIN}\`), through
  \`bridge/bridge-actions.js\`: \`check_death_claim\` (read only) and \`carry_out_wish\`,
  which opens this site's own window where the visitor confirms. Leave Word gets back
  only the reference and what was done.
- Network URL: \`http://localhost:${p.port}/${p.network}\`.

Serve it (from the leaveword folder):

    node starter/skills/agentify-website/scripts/serve_site.mjs sites/${p.dir} --port ${p.port} --open-as localhost

Test it:

    node --test "sites/${p.dir}/tests/*.test.mjs"
`;
}

for (const p of PARTNERS) {
  const out = path.join(ROOT, "sites", p.dir);
  if (existsSync(out)) {
    if (!existsSync(path.join(out, MARK))) throw new Error(`${out} exists and was not built by this script. Not touching it.`);
    rmSync(out, { recursive: true, force: true });
  }
  mkdirSync(path.join(out, "bridge"), { recursive: true });
  mkdirSync(path.join(out, "tests"), { recursive: true });
  writeFileSync(path.join(out, MARK), "This folder is rebuilt by tools/build-partners.mjs.\n");
  cpSync(path.join(SKILL, "runtime"), path.join(out, "runtime"), { recursive: true });
  for (const f of COPY) cpSync(path.join(SRC, f), path.join(out, f));
  mkdirSync(path.join(out, "kit"), { recursive: true });
  for (const f of KIT_FILES) cpSync(path.join(KIT, f), path.join(out, "kit", f));
  for (const f of FILL) writeFileSync(path.join(out, f), fill(readFileSync(path.join(SRC, f), "utf8"), p));
  for (const f of STUBS) cpSync(path.join(SKILL, "templates", "tests", f), path.join(out, "tests", f));
  writeFileSync(path.join(out, `${p.network}.hocon`), fill(readFileSync(path.join(SRC, "network.hocon"), "utf8"), p));
  writeFileSync(path.join(out, "partner-config.js"),
    `// Settings for this fictional partner site, written by tools/build-partners.mjs.\nexport const CONFIG = ${JSON.stringify({ ...p, leaveWordOrigin: LEAVE_WORD_ORIGIN }, null, 2)};\n`);
  writeFileSync(path.join(out, "links.json"), JSON.stringify({ version: 1, networks: { [p.network]: {} } }, null, 2) + "\n");
  writeFileSync(path.join(out, "agent-manifest.json"), manifest(p));
  writeFileSync(path.join(out, "README.md"), readme(p));
  const build = execFileSync(process.execPath, [path.join(SKILL, "scripts", "build_network.mjs"),
    path.join(out, `${p.network}.hocon`), "--manifest", path.join(out, "agent-manifest.json")], { encoding: "utf8" });
  // Leave Word frames this bridge with a 10-second limit: name its files up front.
  BridgePreload.apply(out);
  const warnings = build.split("\n").filter((l) => /WARN|ERROR/.test(l));
  console.log(`${p.name}: built in sites/${p.dir}${warnings.length ? "\n  " + warnings.join("\n  ") : ""}`);
}
