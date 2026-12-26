#!/usr/bin/env node
// Leave Word partner kit: check a site's two partner actions against the kit's schema and
// rules, in Node, with no browser and no packages.
//
// Usage, from the folder that holds kit/:
//   node kit/check-partner.mjs <site folder> [options]
//
//   --handler <path>        The bridge module, relative to the site folder.
//                           Default: bridge/bridge-actions.js
//   --claim <json>          A claim the site's records match:
//                           {"caseNumber":"...","certificateRef":"...","accountRef":"..."}
//                           Default: read from the site's partner-config.js, if it has one.
//   --prefix <code>         The site's reference prefix, such as FB. Default: partner-config.js.
//   --confirm-label <text>  The confirm window's Confirm button. Default: "Confirm this change".
//   --decline-label <text>  Its decline button. Default: "Don't do this".
//   --network <url>         Also run the starter's check_partner on this network URL...
//   --origin <origin>       ...as called from this origin (the executor service's).
//
// It loads the site's handler with a stand-in page and storage, calls each action the way
// the runtime would, and checks:
//   - the site shares exactly check_death_claim (read) and carry_out_wish (irreversible,
//     confirmed in the site's window), only with exact origins, never "*";
//   - the request and reply schemas match the kit's, and the site's runtime accepts them;
//   - check_death_claim matches a good claim, refuses a wrong case, certificate or account,
//     and never changes anything (storage and page);
//   - carry_out_wish refuses a bad request without opening a window, waits for the visitor,
//     changes nothing before Confirm or after Decline, and after Confirm returns the
//     reference the kit's rule gives;
//   - every reply fits legacy-request.schema.json and the action's own output schema.
// It exits with code 1 when any check fails.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { CheckDocument, CheckStorage } from "./check-dom.mjs";
import { partnerReference, referencePattern } from "./reference.js";
import { checkAgainst } from "./schema-check.js";
import { LegacySchemas } from "./schemas.js";

const KIT = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA = JSON.parse(readFileSync(path.join(KIT, "legacy-request.schema.json"), "utf8"));
const WAIT_MS = 60;

function options(argv) {
  const out = { handler: "bridge/bridge-actions.js", confirmLabel: "Confirm this change", declineLabel: "Don't do this" };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const take = () => {
      if (i + 1 >= argv.length) throw new Error(`${a} needs a value.`);
      return argv[++i];
    };
    if (a === "--handler") out.handler = take();
    else if (a === "--claim") out.claim = JSON.parse(take());
    else if (a === "--prefix") out.prefix = take();
    else if (a === "--confirm-label") out.confirmLabel = take();
    else if (a === "--decline-label") out.declineLabel = take();
    else if (a === "--network") out.network = take();
    else if (a === "--origin") out.origin = take();
    else if (a.startsWith("--")) throw new Error(`Unknown option ${a}`);
    else rest.push(a);
  }
  if (rest.length !== 1) throw new Error("Usage: node kit/check-partner.mjs <site folder> [options]");
  out.site = path.resolve(rest[0]);
  return out;
}

export class PartnerKitCheck {
  constructor(opts) {
    this.opts = opts;
    this.results = [];
  }

  pass(what) { this.results.push({ ok: true, what }); }
  skip(what, why) { this.results.push({ ok: true, skipped: true, what, why }); }
  fail(what, why) { this.results.push({ ok: false, what, why }); }
  expect(cond, what, why) { if (cond) this.pass(what); else this.fail(what, why); return !!cond; }

  // The site's settings, when it has a partner-config.js like the example sites.
  async siteConfig() {
    const file = path.join(this.opts.site, "partner-config.js");
    if (!existsSync(file)) return null;
    return (await import(pathToFileURL(file).href)).CONFIG || null;
  }

  async run() {
    const storage = new CheckStorage();
    const doc = new CheckDocument();
    Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true, writable: true });
    globalThis.document = doc;
    globalThis.location = { hash: "", href: "about:blank", origin: "null" };

    const config = await this.siteConfig();
    const claim = this.opts.claim || (config?.notice && { caseNumber: config.notice.caseNumber, certificateRef: config.notice.certificateRef, accountRef: config.accountRef });
    const prefix = this.opts.prefix || config?.prefix;

    const handlerFile = path.join(this.opts.site, this.opts.handler);
    if (!this.expect(existsSync(handlerFile), `handler ${this.opts.handler} exists`, `${handlerFile} not found`)) return this.results;
    const defs = [];
    try {
      const handler = await import(pathToFileURL(handlerFile).href);
      await handler.registerActions({ register: (d) => defs.push(d) });
    } catch (error) {
      this.fail("the handler registers its actions", error.message);
      return this.results;
    }
    const byName = new Map(defs.map((d) => [d.name, d]));
    const claimDef = byName.get("check_death_claim");
    const wishDef = byName.get("carry_out_wish");

    this.checkDefinitions(defs, claimDef, wishDef);
    if (!claimDef || !wishDef) return this.results;
    await this.checkWithRuntime(defs);
    if (!claim) {
      this.fail("a good claim to test with", "pass --claim, or give the site a partner-config.js");
      return this.results;
    }
    const wishes = wishDef.inputSchema?.properties?.wish?.enum || [];
    await this.checkClaimAction(claimDef, claim, storage, doc);
    await this.checkWishAction(wishDef, claim, wishes, prefix, storage, doc);
    if (this.opts.network) this.checkNetwork();
    return this.results;
  }

  checkDefinitions(defs, claimDef, wishDef) {
    this.expect(defs.length === 2 && claimDef && wishDef, "shares exactly check_death_claim and carry_out_wish", `shares: ${defs.map((d) => d.name).join(", ") || "nothing"}`);
    if (!claimDef || !wishDef) return;
    this.expect(claimDef.effect === "read", "check_death_claim is read only (effect read)", `effect is ${claimDef.effect}`);
    this.expect(wishDef.effect === "irreversible", "carry_out_wish is marked irreversible", `effect is ${wishDef.effect}`);
    this.expect(wishDef.confirmsInWindow === true, "carry_out_wish is confirmed in the site's own window", "confirmsInWindow is not true");
    for (const d of [claimDef, wishDef]) {
      this.expect(d.availability === "bridge", `${d.name} is shared through the bridge`, `availability is ${d.availability}`);
      const callers = d.callerOrigins || [];
      const exact = callers.length > 0 && callers.every((o) => o !== "*" && (() => { try { return new URL(o).origin === o; } catch { return false; } })());
      this.expect(exact, `${d.name} is shared only with exact origins, never "*"`, `callerOrigins: ${JSON.stringify(callers)}`);
    }
    const shape = (s) => JSON.stringify(s, (k, v) => (k === "description" ? undefined : v));
    this.expect(shape(claimDef.inputSchema) === shape(LegacySchemas.claimInput()), "check_death_claim's request schema is the kit's", "it differs from kit/schemas.js claimInput()");
    const wishes = wishDef.inputSchema?.properties?.wish?.enum;
    const wishOk = Array.isArray(wishes) && wishes.length > 0 && shape(wishDef.inputSchema) === shape(LegacySchemas.wishInput(wishes));
    this.expect(wishOk, "carry_out_wish's request schema is the kit's, with the site's wishes", "it differs from kit/schemas.js wishInput(wishes)");
    this.expect(shape(claimDef.outputSchema) === shape(LegacySchemas.claimOutput()), "check_death_claim declares the kit's reply schema", claimDef.outputSchema ? "it differs from claimOutput()" : "no outputSchema");
    this.expect(shape(wishDef.outputSchema) === shape(LegacySchemas.wishOutput()), "carry_out_wish declares the kit's reply schema", wishDef.outputSchema ? "it differs from wishOutput()" : "no outputSchema");
  }

  // The site's own copy of the runtime, when it has one, accepts the definitions.
  async checkWithRuntime(defs) {
    const file = path.join(this.opts.site, "runtime", "actions.js");
    if (!existsSync(file)) {
      this.skip("the site's runtime accepts both actions and their schemas", "the site has no runtime/actions.js");
      return;
    }
    const { ActionRegistry, validateData } = await import(pathToFileURL(file).href);
    this.validateData = validateData;
    try {
      const registry = new ActionRegistry();
      for (const d of defs) registry.register({ base: "https://partner.example/", network: "partner" }, d);
      this.pass("the site's runtime accepts both actions and their schemas");
    } catch (error) {
      this.fail("the site's runtime accepts both actions and their schemas", error.message);
    }
  }

  // A reply fits the kit's JSON Schema and the action's own output schema.
  checkReply(kind, reply, what) {
    const problems = checkAgainst(SCHEMA.$defs[kind], reply, SCHEMA);
    this.expect(problems.length === 0, `${what}: the reply fits legacy-request.schema.json`, problems.join("; "));
  }

  async checkClaimAction(def, claim, storage, doc) {
    const before = storage.snapshot();
    const pageBefore = doc.body.children.length;
    const good = await def.execute({ ...claim }, { callerOrigin: def.callerOrigins[0] });
    this.expect(good?.ok === true && good?.claimMatches === true, "check_death_claim matches the good claim", JSON.stringify(good));
    this.checkReply("claimReply", good, "check_death_claim, good claim");
    if (this.validateData) this.runtimeFits(def, good, "check_death_claim, good claim");
    for (const [field, value] of [["caseNumber", "LW-0000-0000"], ["certificateRef", "DC-0000-00"], ["accountRef", "XX-00000"]]) {
      const r = await def.execute({ ...claim, [field]: value }, { callerOrigin: def.callerOrigins[0] });
      this.expect(r?.ok === false && typeof r.reason === "string" && r.reason.length > 0, `check_death_claim refuses a wrong ${field}, with a reason`, JSON.stringify(r));
      this.checkReply("claimReply", r, `check_death_claim, wrong ${field}`);
    }
    this.expect(storage.snapshot() === before, "check_death_claim changes nothing in storage", "storage changed");
    this.expect(doc.body.children.length === pageBefore, "check_death_claim opens nothing on the page", "the page changed");
  }

  runtimeFits(def, reply, what) {
    try {
      this.validateData(def.outputSchema, reply, "result");
      this.pass(`${what}: the reply fits the action's output schema`);
    } catch (error) {
      this.fail(`${what}: the reply fits the action's output schema`, error.message);
    }
  }

  async checkWishAction(def, claim, wishes, prefix, storage, doc) {
    const ctx = { callerOrigin: def.callerOrigins[0] };
    // A request the site refuses: no window, nothing changed.
    const before = storage.snapshot();
    const pageBefore = doc.body.children.length;
    const wrong = await def.execute({ ...claim, caseNumber: "LW-0000-0000", wish: wishes[0] }, ctx);
    this.expect(wrong?.ok === false && wrong?.reason, "carry_out_wish refuses a wrong case", JSON.stringify(wrong));
    this.checkReply("wishReply", wrong, "carry_out_wish, wrong case");
    this.expect(doc.body.children.length === pageBefore, "carry_out_wish opens no window for a request it refuses", "a window opened");
    this.expect(storage.snapshot() === before, "a refused carry_out_wish changes nothing", "storage changed");
    if (this.validateData) {
      let rejected = false;
      try { this.validateData(def.inputSchema, { ...claim, wish: "Send everything to someone else" }, "arguments"); } catch { rejected = true; }
      this.expect(rejected, "a wish the site does not offer is rejected by its request schema", "the schema accepted it");
    }

    // Decline: the window waits, then nothing changes.
    const declined = await this.inWindow(def, { ...claim, wish: wishes[0] }, ctx, storage, doc, this.opts.declineLabel, "decline");
    if (declined) {
      this.expect(declined.ok === false, "after Decline, carry_out_wish reports ok false", JSON.stringify(declined));
      this.checkReply("wishReply", declined, "carry_out_wish, declined");
      this.expect(storage.snapshot() === before, "after Decline nothing changed", "storage changed");
    }

    // Confirm: done, with the reference the kit's rule gives.
    const wish = wishes.at(-1);
    const done = await this.inWindow(def, { ...claim, wish }, ctx, storage, doc, this.opts.confirmLabel, "confirm");
    if (!done) return;
    this.expect(done.ok === true, "after Confirm, carry_out_wish reports ok true", JSON.stringify(done));
    this.checkReply("wishReply", done, "carry_out_wish, confirmed");
    if (this.validateData) this.runtimeFits(def, done, "carry_out_wish, confirmed");
    if (prefix) {
      const expected = partnerReference(prefix, String(claim.caseNumber).trim().toUpperCase(), String(claim.accountRef).trim().toUpperCase(), wish);
      this.expect(done.reference === expected && referencePattern(prefix).test(done.reference), "the reference follows the kit's reference rule", `got ${done.reference}, expected ${expected}`);
    } else {
      this.fail("the reference follows the kit's reference rule", "pass --prefix, or give the site a partner-config.js");
    }
  }

  // Start carry_out_wish, check it waits with nothing changed, then press a button.
  async inWindow(def, request, ctx, storage, doc, label, step) {
    const before = storage.snapshot();
    let settled = false;
    const call = Promise.resolve(def.execute(request, ctx)).then((r) => { settled = true; return r; });
    await new Promise((r) => setTimeout(r, WAIT_MS));
    this.expect(!settled, `carry_out_wish waits for the visitor (${step})`, "it finished without anyone answering");
    this.expect(storage.snapshot() === before, `nothing changes before the visitor answers (${step})`, "storage changed while waiting");
    const button = doc.buttons().get(label);
    if (!this.expect(button, `the site's window shows "${label}"`, `buttons found: ${[...doc.buttons().keys()].join(", ") || "none"}`)) return null;
    button.dispatch("click");
    return call;
  }

  // The starter's check_partner, for the network itself.
  checkNetwork() {
    const script = path.resolve(KIT, "..", "starter", "skills", "agentify-website", "scripts", "check_partner.mjs");
    if (!existsSync(script)) {
      this.fail("the starter's check_partner", `not found at ${script}; clone the starter next to kit/`);
      return;
    }
    const args = [script, this.opts.network, ...(this.opts.origin ? ["--origin", this.opts.origin] : [])];
    try {
      const out = execFileSync(process.execPath, args, { encoding: "utf8" });
      this.pass(`the starter's check_partner: ${out.trim().split("\n").at(-1)}`);
    } catch (error) {
      this.fail("the starter's check_partner", (error.stdout || error.message).trim().split("\n").slice(-3).join(" "));
    }
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  let opts;
  try {
    opts = options(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  const results = await new PartnerKitCheck(opts).run();
  console.log(`Leave Word partner kit check: ${path.basename(opts.site)}`);
  for (const r of results) {
    const mark = r.skipped ? "SKIP" : r.ok ? "PASS" : "FAIL";
    console.log(`${mark}  ${r.what}${r.ok && !r.skipped ? "" : `\n      ${r.why}`}`);
  }
  const failed = results.filter((r) => !r.ok).length;
  const skipped = results.filter((r) => r.skipped).length;
  const ran = results.length - skipped;
  const skipNote = skipped ? `, ${skipped} skipped` : "";
  console.log(failed ? `Result: FAIL (${failed} of ${ran} checks failed${skipNote})` : `Result: PASS (${ran} checks${skipNote})`);
  process.exit(failed ? 1 : 0);
}
