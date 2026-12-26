// Tests for the Leave Word partner kit. Run from the leaveword folder:
//   node --test "kit/tests/*.test.mjs"
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { checkSiteSettings, legacyActionDefinitions } from "../partner-kit.js";
import { partnerReference, referencePattern } from "../reference.js";
import { checkAgainst } from "../schema-check.js";
import { LegacySchemas } from "../schemas.js";

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = path.resolve(KIT, "..");
const SCHEMA = JSON.parse(readFileSync(path.join(KIT, "legacy-request.schema.json"), "utf8"));
const CHECK = path.join(KIT, "check-partner.mjs");
const SITES = ["fernhill-bank", "postwell-mail", "lumen-photos"];

// A schema part with $refs followed, for comparing.
function expand(node) {
  if (Array.isArray(node)) return node.map(expand);
  if (!node || typeof node !== "object") return node;
  if (node.$ref) return expand(node.$ref.slice(2).split("/").reduce((n, k) => n[k], SCHEMA));
  return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, expand(v)]));
}
const shape = (s) => JSON.parse(JSON.stringify(s, (k, v) => (k === "description" ? undefined : v)));

test("the JSON Schema and the action schemas describe the same requests", () => {
  const claim = expand(SCHEMA.$defs.claimRequest);
  assert.deepEqual(shape(LegacySchemas.claimInput()), shape(claim));
  const wish = expand(SCHEMA.$defs.wishRequest);
  const action = shape(LegacySchemas.wishInput(["A wish"]));
  // The action's wish field narrows the schema's to the site's own list.
  assert.deepEqual(action.properties.wish, { type: "string", enum: ["A wish"] });
  delete action.properties.wish;
  const general = shape(wish);
  delete general.properties.wish;
  assert.deepEqual(action, general);
});

test("the JSON Schema and the action schemas describe the same replies", () => {
  for (const [output, reply] of [[LegacySchemas.claimOutput(), "claimReply"], [LegacySchemas.wishOutput(), "wishReply"]]) {
    const shapes = expand(SCHEMA.$defs[reply]).oneOf;
    const allowed = new Set(shapes.flatMap((s) => Object.keys(s.properties)));
    assert.deepEqual(new Set(Object.keys(output.properties)), allowed, `${reply}: the fields differ`);
    assert.deepEqual(output.required, ["ok"]);
    assert.equal(output.properties.ok.type, "boolean");
  }
});

test("replies: matched, done and refused fit; a mix or a made-up field does not", () => {
  const fits = (kind, v) => checkAgainst(SCHEMA.$defs[kind], v, SCHEMA).length === 0;
  assert.ok(fits("claimReply", { ok: true, claimMatches: true, site: "X", wishesThisSiteCanCarryOut: ["a"] }));
  assert.ok(fits("claimReply", { ok: false, reason: "No account.", field: "accountRef" }));
  assert.ok(fits("wishReply", { ok: true, reference: "FB-1FELXU0", whatWasDone: "Done." }));
  assert.ok(fits("wishReply", { ok: false, reason: "Declined." }));
  assert.ok(!fits("wishReply", { ok: true, reason: "Declined." }), "ok true without a reference");
  assert.ok(!fits("wishReply", { ok: true, reference: "not a reference" }));
  assert.ok(!fits("claimReply", { ok: false }), "a refusal needs a reason");
  assert.ok(!fits("claimReply", { ok: true, claimMatches: true, wishesThisSiteCanCarryOut: ["a"], trusteeCodes: "x" }));
  assert.throws(() => checkAgainst({ type: "string", format: "email" }, "a"), /Unsupported schema keyword/);
});

test("the reference rule is the one Leave Word checks, and looks like PREFIX-XXXXXXX", async () => {
  const leaveWord = await import(pathToFileURL(path.join(ROOT, "sites", "leaveword_agentified", "reference.js")).href);
  for (const [p, c, a, w] of [["FB", "LW-2026-0147", "FB-20417", "Open the bank's claim so my executor can settle my account"], ["EX", "LW-2026-0001-R7", "EX-10001", "Close it"]]) {
    const ref = partnerReference(p, c, a, w);
    assert.equal(ref, leaveWord.partnerReference(p, c, a, w));
    assert.match(ref, referencePattern(p));
    assert.notEqual(ref, partnerReference(p, c, a, `${w}.`));
  }
});

test("the kit refuses \"*\", inexact origins and missing handlers", () => {
  const site = { name: "X", callerOrigins: ["https://leaveword.pages.dev"], wishes: ["a"], checkClaim: () => ({}), confirmAndCarryOut: async () => ({}) };
  assert.deepEqual(checkSiteSettings(site), ["https://leaveword.pages.dev"]);
  for (const callerOrigins of [["*"], [], ["https://leaveword.pages.dev/"], ["leaveword.pages.dev"]]) {
    assert.throws(() => checkSiteSettings({ ...site, callerOrigins }), /origin/);
  }
  assert.throws(() => checkSiteSettings({ ...site, checkClaim: undefined }), /checkClaim/);
  const [claim, wish] = legacyActionDefinitions(site);
  assert.equal(claim.effect, "read");
  assert.equal(wish.effect, "irreversible");
  assert.equal(wish.confirmsInWindow, true);
  assert.ok(claim.outputSchema && wish.outputSchema);
});

test("the check passes the three account sites and the example", () => {
  for (const dir of SITES) {
    const out = execFileSync(process.execPath, [CHECK, path.join(ROOT, "sites", dir)], { encoding: "utf8" });
    assert.match(out, /^Result: PASS \(\d+ checks\)$/m, out);
    assert.doesNotMatch(out, /^(FAIL|SKIP)/m);
  }
  const example = execFileSync(process.execPath, [CHECK, path.join(KIT, "example")], { encoding: "utf8" });
  assert.match(example, /^Result: PASS \(\d+ checks, 1 skipped\)$/m, example);
});

// A broken site, written to a temporary folder, that the check must fail.
function brokenSite(name, body) {
  const dir = mkdtempSync(path.join(tmpdir(), `kit-${name}-`));
  mkdirSync(path.join(dir, "bridge"));
  const kit = (f) => pathToFileURL(path.join(KIT, f)).href;
  writeFileSync(path.join(dir, "bridge", "bridge-actions.js"), `
import { registerLegacyActions } from ${JSON.stringify(kit("partner-kit.js"))};
import { LegacySchemas } from ${JSON.stringify(kit("schemas.js"))};
import { confirmInWindow } from ${JSON.stringify(kit("confirm-window.js"))};
import { partnerReference } from ${JSON.stringify(kit("reference.js"))};
const GOOD = { caseNumber: "LW-1", certificateRef: "DC-1", accountRef: "AC-1" };
const WISHES = ["Close it"];
const matches = (r) => r.caseNumber === GOOD.caseNumber && r.certificateRef === GOOD.certificateRef && r.accountRef === GOOD.accountRef;
const refuse = { ok: false, reason: "No match." };
const matched = { ok: true, claimMatches: true, wishesThisSiteCanCarryOut: WISHES };
${body}
`);
  return dir;
}

function runCheck(dir) {
  const r = spawnSync(process.execPath, [CHECK, dir, "--claim", JSON.stringify({ caseNumber: "LW-1", certificateRef: "DC-1", accountRef: "AC-1" }), "--prefix", "AC"], { encoding: "utf8" });
  return { code: r.status, out: r.stdout + r.stderr };
}

const GOOD_PARTS = `
const checkClaim = (r) => (matches(r) ? matched : refuse);
const confirmAndCarryOut = confirmInWindow({
  siteName: "Broken",
  checkWish: (r) => (matches(r) ? { ok: true, willDo: "it closes." } : refuse),
  carryOut: (r) => ({ ok: true, reference: partnerReference("AC", r.caseNumber, r.accountRef, r.wish) }),
});
const site = { name: "Broken", callerOrigins: ["https://leaveword.pages.dev"], wishes: WISHES, checkClaim, confirmAndCarryOut };`;

test("the check fails a site that writes on a read, accepts a wrong case, shares with \"*\", or skips the window", () => {
  const cases = [
    ["sound", `${GOOD_PARTS}\nexport const registerActions = (a) => registerLegacyActions(a, site);`, null],
    ["writes-on-read", `${GOOD_PARTS}\nexport const registerActions = (a) => registerLegacyActions(a, { ...site, checkClaim: (r) => { globalThis.localStorage.setItem("seen", "1"); return checkClaim(r); } });`,
      /FAIL {2}check_death_claim changes nothing in storage/],
    ["accepts-wrong-case", `${GOOD_PARTS}\nexport const registerActions = (a) => registerLegacyActions(a, { ...site, checkClaim: () => matched });`,
      /FAIL {2}check_death_claim refuses a wrong caseNumber/],
    ["star-callers", `${GOOD_PARTS}\nexport const registerActions = (a) => { for (const d of [{ name: "check_death_claim", effect: "read", availability: "bridge", callerOrigins: ["*"], inputSchema: LegacySchemas.claimInput(), outputSchema: LegacySchemas.claimOutput(), execute: checkClaim }, { name: "carry_out_wish", effect: "irreversible", availability: "bridge", callerOrigins: ["*"], confirmsInWindow: true, inputSchema: LegacySchemas.wishInput(WISHES), outputSchema: LegacySchemas.wishOutput(), execute: confirmAndCarryOut }]) a.register(d); };`,
      /FAIL {2}check_death_claim is shared only with exact origins/],
    ["no-window", `${GOOD_PARTS}\nexport const registerActions = (a) => registerLegacyActions(a, { ...site, confirmAndCarryOut: async (r) => (matches(r) ? { ok: true, reference: partnerReference("AC", r.caseNumber, r.accountRef, r.wish) } : refuse) });`,
      /FAIL {2}carry_out_wish waits for the visitor/],
    ["wrong-reference", `${GOOD_PARTS}\nexport const registerActions = (a) => registerLegacyActions(a, { ...site, confirmAndCarryOut: confirmInWindow({ siteName: "Broken", checkWish: (r) => (matches(r) ? { ok: true } : refuse), carryOut: () => ({ ok: true, reference: "AC-0000000" }) }) });`,
      /FAIL {2}the reference follows the kit's reference rule/],
  ];
  for (const [name, body, failure] of cases) {
    const dir = brokenSite(name, body);
    try {
      const { code, out } = runCheck(dir);
      if (failure) {
        assert.equal(code, 1, `${name}: the check passed a broken site.\n${out}`);
        assert.match(out, failure, `${name}:\n${out}`);
      } else {
        assert.equal(code, 0, `${name}: the check failed a sound site.\n${out}`);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});
