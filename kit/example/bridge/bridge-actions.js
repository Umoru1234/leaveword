// Example: a site's bridge module using the Leave Word partner kit. Point your bridge's
// agent-manifest.json "actions.module" at a file like this one.
//
// The records below are a stand-in kept in localStorage. Replace them with calls to your
// own systems: checkClaim must only read, and carryOut is the one place a change happens,
// after the visitor confirmed in your window.
import { confirmInWindow } from "../../confirm-window.js";
import { registerLegacyActions } from "../../partner-kit.js";
import { partnerReference } from "../../reference.js";
import { CONFIG } from "../partner-config.js";

const STORE = "example-partner-done";
const norm = (v) => String(v ?? "").trim().toUpperCase();

class ExampleRecords {
  static done() {
    try { return JSON.parse(globalThis.localStorage?.getItem(STORE) || "{}"); } catch { return {}; }
  }

  // Read only: does this claim match the death notice on file for this account?
  static checkClaim(request) {
    if (norm(request.accountRef) !== CONFIG.accountRef) return { ok: false, reason: `No account ${norm(request.accountRef) || "(none given)"} on record.`, field: "accountRef" };
    if (norm(request.certificateRef) !== CONFIG.notice.certificateRef) return { ok: false, reason: "The death certificate does not match the notice on file.", field: "certificateRef" };
    if (norm(request.caseNumber) !== CONFIG.notice.caseNumber) return { ok: false, reason: "That is not the Leave Word case on file for this account.", field: "caseNumber" };
    return { ok: true, claimMatches: true, site: CONFIG.name, holder: CONFIG.holder, account: CONFIG.accountLabel, wishesThisSiteCanCarryOut: CONFIG.wishes.map((w) => w.wish) };
  }

  // Read only: may this wish be carried out? Says what will happen, for the window.
  static checkWish(request) {
    const claim = ExampleRecords.checkClaim(request);
    if (!claim.ok) return claim;
    const found = CONFIG.wishes.find((w) => w.wish === request.wish);
    if (!found) return { ok: false, reason: `${CONFIG.name} cannot carry out that wish.`, field: "wish" };
    if (ExampleRecords.done()[norm(request.caseNumber)]) return { ok: false, reason: "This request was already carried out." };
    return { ok: true, account: CONFIG.accountLabel, wish: found.wish, willDo: found.willDo, caseNumber: norm(request.caseNumber), certificateRef: CONFIG.notice.certificateRef };
  }

  // The change itself. Called only after the visitor pressed Confirm in your window.
  static carryOut(request) {
    const check = ExampleRecords.checkWish(request);
    if (!check.ok) return check;
    const found = CONFIG.wishes.find((w) => w.wish === request.wish);
    const reference = partnerReference(CONFIG.prefix, check.caseNumber, CONFIG.accountRef, found.wish);
    const done = ExampleRecords.done();
    done[check.caseNumber] = { reference, wish: found.wish };
    globalThis.localStorage?.setItem(STORE, JSON.stringify(done));
    return { ok: true, site: CONFIG.name, reference, account: CONFIG.accountLabel, wish: found.wish, whatWasDone: found.done };
  }
}

export function registerActions(actions) {
  registerLegacyActions(actions, {
    name: CONFIG.name,
    callerOrigins: [CONFIG.leaveWordOrigin],
    wishes: CONFIG.wishes.map((w) => w.wish),
    checkClaim: (request) => ExampleRecords.checkClaim(request),
    confirmAndCarryOut: confirmInWindow({
      siteName: CONFIG.name,
      checkWish: (request) => ExampleRecords.checkWish(request),
      carryOut: (request) => ExampleRecords.carryOut(request),
    }),
  });
}
