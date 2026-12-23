// This partner's made-up records of Maya's account, and the rules for a Leave Word
// request. No page code here: the page, its assistant, the bridge's hidden frame and the
// confirm window all use this one file, so they follow one set of rules.
import { CONFIG } from "./partner-config.js";
import { partnerReference } from "./reference.js";

const STORE_KEY = `${CONFIG.network}-state`;

// This site's localStorage, or none (a test, or a browser that blocks it).
function openStorage() {
  try {
    const s = globalThis.localStorage;
    s.getItem(STORE_KEY);
    return s;
  } catch {
    return null;
  }
}

export class Records {
  constructor() {
    this.storage = openStorage();
    this.state = this.load();
  }

  // Requests done, by Leave Word case number, so each replay of the demo is separate.
  load() {
    let saved = null;
    try {
      saved = JSON.parse(this.storage?.getItem(STORE_KEY) ?? "null");
    } catch {
      saved = null;
    }
    const done = saved?.done && typeof saved.done === "object" ? saved.done : {};
    // A record saved before cases were kept apart had one request at the top.
    if (done.wish) return { done: { [done.caseNumber || CONFIG.notice.caseNumber]: done } };
    return { done };
  }

  // Leave Word's case on file, or the same case with a demo run number, such as
  // LW-2026-0147-R2: each "Start the demo over" in Leave Word starts a new run.
  static caseMatches(caseNumber) {
    const base = CONFIG.notice.caseNumber;
    return caseNumber === base || new RegExp(`^${base}-R[1-9][0-9]{0,3}$`).test(caseNumber);
  }

  save() { this.storage?.setItem(STORE_KEY, JSON.stringify(this.state)); }

  // Read the saved records again, so a change made in another tab or window shows.
  reload() { this.state = this.load(); }

  static wishes() { return CONFIG.wishes.map((w) => w.wish); }

  // What this site shows about the account. The death notice is on file here.
  account() {
    return {
      ok: true,
      site: CONFIG.name,
      holder: CONFIG.holder,
      account: CONFIG.accountLabel,
      details: Object.fromEntries(CONFIG.details),
      deathNoticeOnFile: `Death certificate ${CONFIG.notice.certificateRef}, received ${CONFIG.notice.received} from ${CONFIG.notice.from}, for Leave Word case ${CONFIG.notice.caseNumber}.`,
      wishesThisSiteCanCarryOut: Records.wishes(),
      executorRequests: Object.values(this.state.done).map((d) => ({
        wish: d.wish,
        reference: d.reference,
        caseNumber: d.caseNumber,
        status: "Done",
        whatWasDone: d.whatWasDone || "",
        when: d.at,
      })),
    };
  }

  // Check a death claim against this site's records. Changes nothing.
  checkClaim(args) {
    const caseNumber = String(args?.caseNumber ?? "").trim().toUpperCase();
    const certificateRef = String(args?.certificateRef ?? "").trim().toUpperCase();
    const accountRef = String(args?.accountRef ?? "").trim().toUpperCase();
    if (accountRef !== CONFIG.accountRef) {
      return { ok: false, reason: `${CONFIG.name} has no account ${accountRef || "(none given)"} on record.`, field: "accountRef" };
    }
    if (certificateRef !== CONFIG.notice.certificateRef) {
      return { ok: false, reason: `Death certificate ${certificateRef || "(none given)"} does not match the notice on file for this account.`, field: "certificateRef" };
    }
    if (!Records.caseMatches(caseNumber)) {
      return { ok: false, reason: `Case ${caseNumber || "(none given)"} is not the Leave Word case on file for this account.`, field: "caseNumber" };
    }
    return {
      ok: true,
      claimMatches: true,
      site: CONFIG.name,
      holder: CONFIG.holder,
      account: CONFIG.accountLabel,
      wishesThisSiteCanCarryOut: Records.wishes(),
    };
  }

  // The read-only check in front of carryOut.
  checkWish(args) {
    const claim = this.checkClaim(args);
    if (!claim.ok) return claim;
    const found = CONFIG.wishes.find((w) => w.wish === args.wish);
    if (!found) return { ok: false, reason: `${CONFIG.name} cannot carry out that wish for this account.`, field: "wish" };
    const caseNumber = String(args.caseNumber).trim().toUpperCase();
    const earlier = this.state.done[caseNumber];
    if (earlier) {
      return { ok: false, reason: `An executor request for this account was already carried out for case ${caseNumber} (reference ${earlier.reference}).` };
    }
    return {
      ok: true,
      account: CONFIG.accountLabel,
      wish: found.wish,
      // What WILL happen, for the page and windows before the visitor confirms.
      willDo: found.willDo,
      done: found.done,
      caseNumber,
      certificateRef: CONFIG.notice.certificateRef,
      accountRef: CONFIG.accountRef,
    };
  }

  // Carry out one of Maya's wishes, after the visitor confirmed on this site.
  carryOut(args) {
    const check = this.checkWish(args);
    if (!check.ok) return check;
    const reference = partnerReference(CONFIG.prefix, check.caseNumber, check.accountRef, check.wish);
    this.state.done[check.caseNumber] = { wish: check.wish, reference, caseNumber: check.caseNumber, whatWasDone: check.done, at: new Date().toLocaleString() };
    this.save();
    return {
      ok: true,
      site: CONFIG.name,
      reference,
      account: check.account,
      wish: check.wish,
      whatWasDone: check.done,
    };
  }

  reset() {
    this.state = { done: {} };
    this.save();
  }
}
