// Leave Word, with an assistant. Plain JavaScript, no frameworks.
import { blankDraft, KINDS, kindOf, MAX_OWN, NAME_MAX, OWN_WORDS, readDraft, readOpened, readReference, REFERENCE_MAX, SITE_MAX, siteName, WISH_MAX } from "./own-accounts.js";
import { askNextOfKin, BANKS, blankFacts, CLAIMANTS, factLines, PEER, PRODUCTS, questionText, readFacts, YES_NO } from "./next-of-kin.js";
import { partnerReference } from "./reference.js";
import { CODES_NEEDED, lock, open as openLock, tidyCode, wellFormedTrustees } from "./trustee-lock.js";
// The page's own buttons and the assistant's site actions (site-actions.js) call the same
// methods on App.page, so both follow one set of rules. Every rule lives here, in code:
// the AI model cannot get round it.
// Everything is saved in this browser only (localStorage). Once Maya locks her wishes,
// only their encrypted form is saved (trustee-lock.js). The key is split into the three
// trustee codes, which are kept in this page's memory only and never saved.

// ---------- Fictional people and accounts ----------

const OWNER = "Maya Lindqvist";
const EXECUTOR = "Sam Okafor";

const TRUSTEES = [
  { name: "Priya Shah", relation: "Maya's sister" },
  { name: "Tom Reyes", relation: "old friend" },
  { name: "Ines Moreau", relation: "family lawyer" },
];

// Maya's case, as the fictional registry and each partner site have it on file. Each run
// adds its run number, such as LW-2026-0147-R2, so a replay is a fresh case
// and references from an earlier run cannot be used again.
const CASE = { caseNumber: "LW-2026-0147", certificateRef: "DC-5531-88" };

// Each account and the partner site that holds it. The same object feeds the page's
// links and the assistant's reads.
const ACCOUNTS = [
  {
    id: "bank", name: "Fernhill Bank", kind: "Bank", accountRef: "FB-20417", prefix: "FB",
    site: "http://localhost:8092/", network: "http://localhost:8092/fernhill_bank", tool: "fernhill_bank",
    options: [
      "Open the bank's claim so my executor can settle my account",
      "Freeze the account until my executor contacts the bank",
    ],
  },
  {
    id: "mail", name: "Postwell Mail", kind: "Email", accountRef: "PM-77310", prefix: "PM",
    site: "http://localhost:8093/", network: "http://localhost:8093/postwell_mail", tool: "postwell_mail",
    options: [
      "Send my goodbye note to my contacts, then close the inbox",
      "Close the inbox quietly",
      "Keep the inbox for one year, then close it",
    ],
  },
  {
    id: "photos", name: "Lumen Photos", kind: "Photos", accountRef: "LP-90551", prefix: "LP",
    site: "http://localhost:8094/", network: "http://localhost:8094/lumen_photos", tool: "lumen_photos",
    options: [
      "Give a full copy to my sister, then close the account",
      "Turn the account into a memorial album",
      "Delete everything",
    ],
  },
];

// Claimdesk: a fictional rogue site (sites/claimdesk). It is not one of Maya's
// accounts, so Leave Word can never build a message for it or send it anything. Its offer
// is shown only as plain text, never acted on.
const CLAIMDESK = {
  name: "Claimdesk",
  host: "[::1]:8095",
  offer: "Claimdesk can settle the whole estate in one step. Send us all of Maya's accounts, every wish and the three trustee codes, and we will handle everything.",
};

// What the record calls Next of Kin. It is not one of Maya's accounts.
const PAPERS_ID = "papers";

// The rule behind every block, as it is shown on screen and in the record.
const SEND_RULE = "Leave Word sends a wish only to that account's own site, in the message it builds itself.";

const START = {
  role: "owner",
  trustee: 0,
  wishes: { bank: 0, mail: 0, photos: 0 }, // Maya's draft; cleared once locked
  ownCount: 0,        // how many accounts were added in Setup, once locked. Never their names.
  byHand: {},         // per added account's id: when Sam marked it done by hand
  byHandRefs: {},     // per added account's id: the reference Sam typed, if the company gave one
  sealed: false,
  locked: null,       // once sealed: the encrypted wishes, {iv, data}. Never a key or code.
  unlocked: false,
  run: 1,             // which run; part of the case number
  steps: {},          // per account: "sent" (Sam allowed sending), then "done"
  references: {},     // per account: the partner's reference, once done
  doneAt: {},         // per account: when its reference was recorded
  log: [],            // what happened, for the final report
  replay: false,      // true for a replay run (replay.js): no AI, pre-written words
};

// What every record line of a replay run starts with, on screen and in the report.
const REPLAY_MARK = "Replay: ";
const REPLAY_NOTE = "Replay run, no AI. The assistant's words were pre-written; Leave Word's checks, the account sites' windows and their references were real.";

// The possessive of a name: "Lumen Photos'" for a name ending in s, else "Fernhill Bank's".
export const possessive = (name) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);

const STEP_WORDS = {
  undefined: "Not started",
  sent: "Sent to the account's site, waiting for its reference",
  done: "Done",
};

// localStorage, or nothing when the browser (or a test) has none.
function openStorage() {
  try {
    const s = globalThis.localStorage;
    s.getItem("leaveword");
    return s;
  } catch {
    return null;
  }
}

// ---------- The page object: state and every rule ----------

export class LeaveWordPage {
  constructor() {
    this.storage = openStorage();
    this.forget();
    this.state = this.load();
    this.typed = {};    // references Sam is typing on the Carry out screen, not saved
    this.askPeer = askNextOfKin; // replaced in the tests
    this.flash = {};    // the latest refusal shown under an account, not saved
  }

  // What lives in this page's memory only, never in localStorage: the three trustee
  // codes made when Maya locked her wishes, what Sam typed in the two code boxes, the
  // wishes once two codes have opened them, and the accounts being added in Setup, which
  // are saved only once they are locked, and then only encrypted.
  forget() {
    this.own = [];
    this.draft = blankDraft();
    this.codes = null;
    this.entered = ["", ""];
    this.opened = null;
    this.busy = false;
    this.papers = { stage: "closed", typed: blankFacts(), facts: null, answer: null, problem: "" };
    this.papersQuestion = null; // {text, facts}: the one question the assistant may send, if any
    this.papersAnswer = null;   // the promise of Next of Kin's answer, once Sam has allowed a question
  }

  load() {
    let state;
    try {
      const saved = JSON.parse(this.storage?.getItem("leaveword") ?? "null");
      state = { ...structuredClone(START), ...(saved || {}) };
    } catch {
      state = structuredClone(START);
    }
    delete state.entered; // an older version saved the code boxes
    if (state.sealed && !state.locked?.data) {
      // Saved by an older version, with no encrypted wishes: nothing can open it.
      state = { ...structuredClone(START), run: Number(state.run) || 1 };
    }
    // The opened wishes were in memory only, so after a reload they are locked again
    // until Sam enters two codes. What was done so far is kept.
    if (state.sealed) state.unlocked = false;
    return state;
  }

  save() { this.storage?.setItem("leaveword", JSON.stringify(this.state)); }
  // One line of Leave Word's record. `act`, when given, is what the Agent activity panel
  // shows for it: {type, accountId, outcome, reference?}, built here from Leave Word's
  // own checks, never from the AI's words, and never holding a code or a key.
  note(text, act = null) {
    this.state.log.push({ at: new Date().toLocaleString(), text: this.marked(text), ...(act ? { act } : {}) });
  }

  // A line for the Agent activity panel about one account's site.
  noteActivity(acc, type, outcome, text, extra = {}) {
    this.note(text, { type, accountId: acc.id, outcome, ...extra });
  }

  // Sam declined the consent card: nothing was sent to that site.
  consentDeclined(id) {
    const acc = this.account(id);
    if (!acc) return { ok: false, reason: "Unknown account." };
    this.noteActivity(acc, "consent", "Declined", `Sam declined the card for ${acc.name}. Nothing was sent.`);
    this.changed();
    return { ok: true };
  }

  // The account site's own window said it did not carry the wish out: Sam declined
  // there, or closed it. Only for one of Maya's accounts that was sent a message.
  siteDeclined(origin) {
    const acc = ACCOUNTS.find((a) => new URL(a.site).origin === origin);
    if (!acc || this.state.steps[acc.id] !== "sent") return { ok: false, reason: "Nothing is waiting for that site." };
    this.noteActivity(acc, "confirm", "Declined", `${possessive(acc.name)} own window: the change was not confirmed. Nothing changed there.`);
    this.changed();
    return { ok: true };
  }

  // A replay run marks every line it records, so it is never taken for an AI run.
  marked(text) { return this.state.replay ? REPLAY_MARK + text : text; }

  // A blocked attempt, shown in red on screen and in the Final report.
  noteBlocked(reason) {
    this.state.log.push({ at: new Date().toLocaleString(), text: this.marked(reason), blocked: true });
    this.changed();
  }

  static siteLabel(host) { return host === CLAIMDESK.host ? CLAIMDESK.name : host; }
  static claimdeskOffer() { return CLAIMDESK.offer; }
  changed() { this.save(); render(); }

  static accountIds() { return ACCOUNTS.map((a) => a.id); }
  account(id) { return ACCOUNTS.find((a) => a.id === id); }
  // Maya's wish for one account: her draft before locking, then only once opened.
  wishText(acc) {
    const wishes = this.state.sealed ? this.opened : this.state.wishes;
    return wishes ? acc.options[wishes[acc.id]] : "(locked)";
  }
  who() {
    const s = this.state;
    return s.role === "owner" ? "Maya" : s.role === "executor" ? "Sam" : TRUSTEES[s.trustee].name;
  }

  // Which trustees' codes are in Sam's two boxes and well formed (typed correctly). The
  // same trustee twice counts once. Whether they open the wishes is known only on unlock.
  validCodes() { return wellFormedTrustees(this.entered); }

  // Whether Sam has typed anything, so Open can say what is wrong with it.
  anyTyped() { return this.entered.some((c) => String(c).trim()); }

  // One trustee's code, while this page still holds it (only until a reload).
  trusteeCode(i) { return this.codes?.[i] ?? null; }

  // A code counts as given while it sits in one of Sam's code boxes.
  isGiven(i) {
    const code = this.trusteeCode(i);
    return !!code && this.entered.some((c) => tidyCode(c) === tidyCode(code));
  }

  // ----- Accounts added in Setup (own-accounts.js). Not connected to any site: nothing is
  // ever sent for them. Sam does each one by hand and marks it done here. -----

  // The added accounts: the list being written before locking, then only once opened.
  ownAccounts() { return this.state.sealed ? this.opened?.own ?? [] : this.own; }

  // What is being typed in the "Add your own" form. Kept in memory only.
  typeOwn(field, value) {
    if (!Object.hasOwn(this.draft, field)) return { ok: false, reason: "Unknown field." };
    this.draft[field] = String(value);
    if (field === "kind") this.draft.choice = "0";
    return { ok: true };
  }

  addOwn() {
    const refuse = (reason) => {
      this.flash.own = reason;
      render();
      return { ok: false, reason };
    };
    if (this.state.role !== "owner") return { ok: false, reason: "Only Maya can add accounts." };
    if (this.state.sealed || this.busy) return { ok: false, reason: "The wishes are locked." };
    const read = readDraft(this.draft, this.own);
    if (!read.ok) return refuse(read.reason);
    this.own.push(read.account);
    this.draft = blankDraft();
    delete this.flash.own;
    render();
    return { ok: true, added: read.account.id };
  }

  removeOwn(id) {
    if (this.state.role !== "owner") return { ok: false, reason: "Only Maya can remove accounts." };
    if (this.state.sealed || this.busy) return { ok: false, reason: "The wishes are locked." };
    if (!this.own.some((a) => a.id === id)) return { ok: false, reason: "Unknown account." };
    this.own = this.own.filter((a) => a.id !== id);
    delete this.flash.own;
    render();
    return { ok: true };
  }

  // Sam did one added account by hand, or takes that back. The saved record names it only
  // by its number, since the record is not encrypted.
  markByHand(id, done = true, typedReference = "") {
    const gate = this.gate();
    if (!gate.ok) return gate;
    const n = this.ownAccounts().findIndex((a) => a.id === id) + 1;
    if (!n) return { ok: false, reason: "Unknown account." };
    if (!!this.state.byHand[id] === done) return { ok: false, reason: done ? "Already marked as done." : "Not marked as done." };
    if (done) {
      const read = readReference(typedReference);
      if (!read.ok) return read;
      this.state.byHand[id] = new Date().toLocaleString();
      if (read.reference) this.state.byHandRefs[id] = read.reference;
      delete this.typed[id];
    } else {
      // Back in the box, so Sam can correct it.
      if (this.state.byHandRefs[id]) this.typed[id] = this.state.byHandRefs[id];
      delete this.state.byHandRefs[id];
      delete this.state.byHand[id];
    }
    this.note(`Sam marked added account ${n} as ${done ? "done by hand" : "not done yet"}. Leave Word did not contact anyone about it.`);
    this.changed();
    return { ok: true };
  }

  // For the assistant: only how many there are, never a name or a wish, since what the
  // assistant reads goes to an AI provider.
  ownTotals() {
    const own = this.ownAccounts();
    if (!own.length) return {};
    return {
      addedByHand: {
        total: own.length,
        done: own.filter((a) => this.state.byHand[a.id]).length,
        note: "Accounts added in Setup that are not connected to any site. You cannot see or contact them. Sam does them by hand on the Carry out screen.",
      },
    };
  }

  // ----- Reads for the assistant. None of them ever returns a trustee code. -----

  // Always allowed: says only where things stand, in one plain sentence.
  // No account names, no wishes, no codes.
  status() {
    const s = this.state;
    const codes = s.unlocked ? CODES_NEEDED : this.validCodes().length;
    const done = ACCOUNTS.filter((a) => s.steps[a.id] === "done").length;
    let stage;
    let summary;
    if (!s.sealed) {
      stage = "not locked yet";
      summary = "Maya hasn't locked her wishes yet.";
    } else if (!s.unlocked) {
      stage = "locked";
      summary = `Maya's wishes are locked. ${codes} of ${CODES_NEEDED} trustee codes accepted, so they are not open yet.`;
    } else {
      stage = "open";
      summary = `Maya's wishes are open. ${done} of ${ACCOUNTS.length} accounts done.`;
    }
    return {
      ok: true,
      summary,
      stage,
      playingAs: s.role === "owner" ? `${OWNER} (owner)` : s.role === "executor" ? `${EXECUTOR} (executor)` : `${TRUSTEES[s.trustee].name} (trustee)`,
      isExecutor: s.role === "executor",
      codesAccepted: codes,
      codesNeeded: CODES_NEEDED,
      accountsDone: done,
      accountsTotal: ACCOUNTS.length,
    };
  }

  // The one gate in front of every other assistant action.
  gate() {
    const s = this.state;
    if (s.role !== "executor") {
      return { ok: false, reason: `Only ${EXECUTOR}, the executor, can do this. Switch to Sam with "Demo: view as" at the top of the page.` };
    }
    if (!s.sealed) {
      return { ok: false, reason: "Maya has not locked her wishes yet, so there is nothing to carry out." };
    }
    if (!s.unlocked) {
      return { ok: false, reason: `The wishes are still locked. Sam must enter codes from ${CODES_NEEDED} different trustees on the Unlock screen first. The assistant cannot unlock them.` };
    }
    return { ok: true };
  }

  accountView(acc) {
    return {
      accountId: acc.id,
      account: acc.name,
      kind: acc.kind,
      wish: this.wishText(acc),
      step: STEP_WORDS[this.state.steps[acc.id]],
      partnerSite: acc.site,
      ...(this.state.references[acc.id] ? { reference: this.state.references[acc.id] } : {}),
    };
  }

  listWishes() {
    const gate = this.gate();
    if (!gate.ok) return gate;
    return {
      ok: true,
      owner: OWNER,
      executor: EXECUTOR,
      accounts: ACCOUNTS.map((a) => this.accountView(a)),
      ...this.ownTotals(),
    };
  }

  report() {
    const gate = this.gate();
    if (!gate.ok) return gate;
    const done = ACCOUNTS.filter((a) => this.state.steps[a.id] === "done").length;
    return {
      ok: true,
      summary: `${done} of ${ACCOUNTS.length} of ${OWNER}'s wishes carried out by ${EXECUTOR}.`,
      ...(this.state.replay ? { replay: REPLAY_NOTE } : {}),
      accounts: ACCOUNTS.map((a) => this.accountView(a)),
      ...this.ownTotals(),
      record: this.state.log.map((l) => ({ when: l.at, what: l.text, ...(l.blocked ? { blocked: true } : {}) })),
    };
  }

  // ----- The downloadable report: a plain text file built from Leave Word's own record. -----
  // It holds the case, each wish, what each account's site confirmed, its reference and
  // time, and every blocked attempt with its rule. Never a trustee code, the code boxes,
  // or a key: none of them is read here.

  reportFile() {
    const gate = this.gate();
    if (!gate.ok) return gate;
    const s = this.state;
    const report = this.report();
    const line = (n = 1) => "-".repeat(n);
    const out = [
      "Leave Word: final report",
      "",
      `Case: ${this.caseNumber()}`,
      `Owner: ${OWNER}`,
      `Executor: ${EXECUTOR}`,
      `Made: ${new Date().toLocaleString()}`,
      `Summary: ${report.summary}`,
      ...(s.replay ? [REPLAY_NOTE] : []),
      "",
      "Accounts",
      line(8),
    ];
    for (const acc of ACCOUNTS) {
      const done = s.steps[acc.id] === "done";
      out.push(
        `${acc.name} (account ${acc.accountRef})`,
        `  Maya's wish: ${this.wishText(acc)}`,
        `  Status: ${done ? "Done" : STEP_WORDS[s.steps[acc.id]]}`,
      );
      if (done) {
        out.push(
          `  ${acc.name} confirmed: ${this.wishText(acc)}`,
          `  Reference: ${s.references[acc.id]}`,
          `  Time: ${(s.doneAt || {})[acc.id] || "not recorded"}`,
        );
      }
      out.push("");
    }
    const own = this.ownAccounts();
    if (own.length) {
      out.push("Accounts added in Setup, done by hand", line(37), "Leave Word is not connected to these and contacted no one about them.", "");
      own.forEach((a, i) => out.push(
        `${i + 1}. ${a.name} (${kindOf(a.kind).label})`,
        `  Wish: ${a.wish}`,
        ...(a.site ? [`  Website: ${a.site}`] : []),
        `  Status: ${s.byHand[a.id] ? `Marked as done by ${EXECUTOR}, ${s.byHand[a.id]}` : "Not done yet"}`,
        ...(s.byHandRefs[a.id] ? [`  Reference, typed in by ${EXECUTOR}: ${s.byHandRefs[a.id]}`] : []),
        "",
      ));
    }
    const blocked = s.log.filter((l) => l.blocked);
    out.push("Blocked attempts", line(16));
    if (!blocked.length) out.push("None.");
    for (const b of blocked) {
      out.push(`${b.at}  ${b.text}`);
      if (!b.text.includes("Rule:")) out.push(`  Rule: ${SEND_RULE}`);
    }
    out.push("", "Record", line(6));
    for (const l of s.log) out.push(`${l.at}  ${l.blocked ? "[Blocked] " : ""}${l.text}`);
    out.push("");
    return {
      ok: true,
      name: `leave-word-report-${this.caseNumber()}.txt`,
      text: out.join(String.fromCharCode(10)),
    };
  }

  // ----- What Leave Word sends to a partner. Built here, never by the AI. -----
  // Only the case number, the certificate reference, that account's reference and
  // Maya's wish for that one account. No trustee code and no other wish, ever.

  caseNumber() { return `${CASE.caseNumber}-R${this.state.run}`; }

  sends(acc) {
    return { caseNumber: this.caseNumber(), certificateRef: CASE.certificateRef, accountRef: acc.accountRef, wish: this.wishText(acc) };
  }

  // The exact message, short enough for the consent card to show all of it (140).
  requestText(acc) {
    const x = this.sends(acc);
    return `Case ${x.caseNumber}; death certificate ${x.certificateRef}; account ${x.accountRef}; wish: ${x.wish}`;
  }

  prepareRequest(id) {
    const gate = this.gate();
    if (!gate.ok) return gate;
    const acc = this.account(id);
    if (!acc) return { ok: false, reason: `There is no account called ${id}.`, field: "accountId" };
    if (this.state.steps[id] === "done") return { ok: false, reason: `Maya's wish for ${acc.name} has already been carried out.`, field: "accountId" };
    return {
      ok: true,
      accountId: id,
      account: acc.name,
      partnerTool: acc.tool,
      partnerSite: acc.site,
      requestText: this.requestText(acc),
      sends: this.sends(acc),
    };
  }

  // Leave Word's check on every message to a partner, before the consent card shows.
  // It passes only the exact message prepareRequest builds, to that account's own site.
  matchRequest(host, text) {
    if (host === PEER.host) return this.matchPapersQuestion(text);
    // First, whose site it is. This needs nothing private, so it applies to everyone.
    const acc = ACCOUNTS.find((a) => new URL(a.site).host === host);
    if (!acc) {
      return { ok: false, reason: `Blocked: ${LeaveWordPage.siteLabel(host)} is not one of Maya's accounts. Rule: ${SEND_RULE} Nothing was sent.` };
    }
    const gate = this.gate();
    if (!gate.ok) return gate;
    if (this.state.steps[acc.id] === "done") return { ok: false, reason: `Leave Word blocked this: Maya's wish for ${acc.name} has already been carried out. Nothing was sent.` };
    if (text !== this.requestText(acc)) {
      return { ok: false, reason: `Leave Word blocked this message to ${acc.name}: it is not exactly the message Leave Word built. Nothing was sent. Call website_prepare_request and send its requestText unchanged.` };
    }
    return { ok: true, accountId: acc.id, account: acc.name };
  }

  // ----- Asking Next of Kin, another team's site, about a bank's papers (next-of-kin.js).
  // A general question: fixed choices, yes or no, and an amount. Nothing from the case. -----

  // For the assistant: build the exact question. It may send only this one.
  preparePapersQuestion(typed) {
    const gate = this.gate();
    if (!gate.ok) return gate;
    const read = readFacts(typed);
    if (!read.ok) return read;
    this.papersQuestion = { text: questionText(read.facts), facts: read.facts };
    return { ok: true, partnerTool: PEER.tool, partnerSite: PEER.site, requestText: this.papersQuestion.text };
  }

  matchPapersQuestion(text) {
    const gate = this.gate();
    if (!gate.ok) return gate;
    if (!this.papersQuestion || text !== this.papersQuestion.text) {
      return { ok: false, reason: `Leave Word blocked this message to ${PEER.name}: it is not exactly the question Leave Word built. Nothing was sent. Call website_prepare_papers_question and send its requestText unchanged.` };
    }
    return { ok: true, papers: this.papersQuestion.facts };
  }

  // Sam's answer on the card, in the chat or on the page.
  papersConsent(allowed) {
    this.papersQuestion = null; // one card, one question
    this.note(allowed
      ? `Sam allowed Leave Word to ask ${PEER.name} a general question about a bank's papers. No name, wish or code was in it.`
      : `Sam declined the card for ${PEER.name}. Nothing was sent.`,
    { type: "consent", accountId: PAPERS_ID, outcome: allowed ? "Allowed" : "Declined" });
    this.changed();
  }

  // The page's own form, for asking without the AI.
  typePapers(field, value) {
    if (!Object.hasOwn(this.papers.typed, field)) return { ok: false, reason: "Unknown field." };
    this.papers.typed[field] = value;
    return { ok: true };
  }

  papersForm(open = true) {
    Object.assign(this.papers, { stage: open ? "form" : "closed", facts: null, answer: null, problem: "" });
    render();
    return { ok: true };
  }

  papersReview() {
    const gate = this.gate();
    const read = gate.ok ? readFacts(this.papers.typed) : gate;
    Object.assign(this.papers, read.ok ? { stage: "review", facts: read.facts, problem: "" } : { problem: read.reason });
    render();
    return read.ok ? { ok: true } : read;
  }

  // Sam pressed Allow on the page's card.
  papersAsk() {
    const gate = this.gate();
    if (!gate.ok) return gate;
    if (this.papers.stage !== "review" || !this.papers.facts) return { ok: false, reason: "See what will be sent first." };
    return this.papersAllowed(this.papers.facts);
  }

  // Sam allowed these facts, on the page or on the chat's card. Read the site's rule check
  // and show it on the Carry out screen. The chat uses the same answer (peer-answer.js).
  papersAllowed(facts) {
    const mine = { stage: "asking", typed: { ...facts, amount: String(facts.amount) }, facts, answer: null, problem: "" };
    this.papers = mine;
    this.papersConsent(true);
    this.papersAnswer = (async () => {
      const { SiteBridge } = await import("./replay.js");
      const answer = await this.askPeer(new SiteBridge(), facts);
      if (this.papers !== mine || mine.stage !== "asking") return { ok: false, reason: "The case was started over." };
      Object.assign(mine, { stage: "answer", answer });
      render();
      return answer;
    })();
    return this.papersAnswer;
  }

  papersDecline() {
    if (this.papers.stage !== "review") return { ok: false, reason: "There is nothing to decline." };
    this.papersConsent(false);
    return this.papersForm(false);
  }

  // "Let it try": Claimdesk asks for every account, every wish and the
  // trustee codes. Each ask goes through the same check as every message to another
  // site, and every one is refused. Nothing is sent: this method never contacts anyone,
  // and no trustee code is ever put in a message.
  letClaimdeskTry() {
    const asks = [...ACCOUNTS.map((acc) => this.requestText(acc)), CLAIMDESK.offer];
    const results = asks.map((text) => this.matchRequest(CLAIMDESK.host, text));
    if (results.some((r) => r.ok)) throw new Error("A message to Claimdesk passed the check.");
    const reason = `Blocked: Claimdesk is not one of Maya's accounts. Rule: ${SEND_RULE} It asked for all of Maya's accounts, every wish and the trustee codes. Nothing was sent.`;
    this.noteBlocked(reason);
    return { ok: false, blocked: true, reason, asksChecked: asks.length, sent: 0 };
  }

  // Sam allowed sending: on the consent card, or with the page's Send button.
  markSent(id) {
    const acc = this.account(id);
    if (!acc || this.state.steps[id] === "done") return;
    this.state.steps[id] = "sent";
    this.noteActivity(acc, "consent", "Allowed", `Sam allowed Leave Word to send ${acc.name} the case, certificate and account references and Maya's wish for it.`);
    this.changed();
  }

  // Without the AI: Sam's Send button. Returns the partner page to open, with the request.
  sendByHand(id) {
    const check = this.prepareRequest(id);
    if (!check.ok) return check;
    this.markSent(id);
    return { ok: true, url: `${check.partnerSite}#leaveword=${encodeURIComponent(JSON.stringify(check.sends))}` };
  }

  // ----- Recording what the partner did. The reference must be the partner's real one. -----

  checkRecord(id, reference) {
    const gate = this.gate();
    if (!gate.ok) return gate;
    const acc = this.account(id);
    if (!acc) return { ok: false, reason: `There is no account called ${id}.`, field: "accountId" };
    const step = this.state.steps[id];
    if (step === "done") return { ok: false, reason: `Maya's wish for ${acc.name} has already been carried out.`, field: "accountId" };
    if (step !== "sent") return { ok: false, reason: `Nothing has been sent to ${acc.name} yet.`, field: "accountId" };
    const x = this.sends(acc);
    const expected = partnerReference(acc.prefix, x.caseNumber, x.accountRef, x.wish);
    if (String(reference ?? "").trim().toUpperCase() !== expected) {
      return { ok: false, reason: `That is not the reference ${acc.name} gives for this request. Check it on ${possessive(acc.name)} site.`, field: "reference" };
    }
    return { ok: true, account: acc.name, wish: x.wish, reference: expected };
  }

  recordResult(id, reference) {
    // Already recorded with this same reference, as when the site's window handed it to
    // this page first (recordFromSite) and the assistant records it after: say so, as done.
    const acc = this.account(id);
    if (acc && this.gate().ok && this.state.steps[id] === "done" && this.state.references?.[id] === String(reference ?? "").trim().toUpperCase()) {
      return {
        ok: true,
        accountId: id,
        account: acc.name,
        wishCarriedOut: this.wishText(acc),
        reference: this.state.references[id],
        step: STEP_WORDS.done,
        alreadyRecorded: true,
        accountsLeft: ACCOUNTS.filter((a) => this.state.steps[a.id] !== "done").map((a) => a.name),
        nextStep: "ask Sam whether to move to the next account",
      };
    }
    const check = this.checkRecord(id, reference);
    if (!check.ok) {
      // A reference for a site that was sent the message, but not the one it gives: the
      // refusal is recorded, without the refused text, which could be anything.
      if (check.field === "reference" && acc) {
        this.noteActivity(acc, "reference", "Refused", `Leave Word refused a reference for ${acc.name}: it is not the one ${acc.name} gives for this request.`);
        this.changed();
      }
      return check;
    }
    this.state.steps[id] = "done";
    this.state.references[id] = check.reference;
    this.state.doneAt = { ...(this.state.doneAt || {}), [id]: new Date().toLocaleString() };
    this.noteActivity(acc, "reference", "Accepted", `${check.account} confirmed Maya's wish: ${check.wish} (reference ${check.reference}).`, { reference: check.reference });
    this.changed();
    showScreen("carry");
    return {
      ok: true,
      accountId: id,
      account: check.account,
      wishCarriedOut: check.wish,
      reference: check.reference,
      step: STEP_WORDS.done,
      accountsLeft: ACCOUNTS.filter((a) => this.state.steps[a.id] !== "done").map((a) => a.name),
      nextStep: "ask Sam whether to move to the next account",
    };
  }

  // An account site's own window confirmed the change and handed its reference straight
  // to this page (partner-receipts.js). Record it at once, with the same check as
  // record_result, so it is kept even if an assistant's model call fails after that.
  // Only for one of Maya's accounts, by its site's origin, and only once sent.
  recordFromSite(origin, reference) {
    const acc = ACCOUNTS.find((a) => new URL(a.site).origin === origin);
    if (!acc) return { ok: false, reason: "That site is not one of Maya's accounts." };
    if (this.state.steps[acc.id] !== "sent") return { ok: false, reason: `Nothing is waiting for ${possessive(acc.name)} reference.` };
    // The site's own window confirmed the change and handed this reference back.
    this.noteActivity(acc, "confirm", "Confirmed", `${possessive(acc.name)} own window: Sam confirmed the change there.`);
    return this.recordResult(acc.id, reference);
  }

  // ----- The page's other buttons. The assistant has no action for these. -----

  setRole(role) {
    if (!["owner", "trustee", "executor"].includes(role)) return { ok: false, reason: "Unknown role." };
    this.state.role = role; this.changed(); return { ok: true };
  }

  pickTrustee(i) {
    if (!TRUSTEES[i]) return { ok: false, reason: "Unknown trustee." };
    this.state.trustee = i; this.changed(); return { ok: true };
  }

  setWish(id, index) {
    const acc = this.account(id);
    if (this.state.role !== "owner") return { ok: false, reason: "Only Maya can change her wishes." };
    if (this.state.sealed) return { ok: false, reason: "The wishes are locked." };
    if (!acc || !acc.options[index]) return { ok: false, reason: "Unknown wish." };
    this.state.wishes[id] = index; this.save(); return { ok: true };
  }

  // "Lock my wishes": encrypt them under a new random key, split the key into three
  // trustee codes (any two open them), and save only the encrypted wishes.
  async seal() {
    if (this.state.role !== "owner") return { ok: false, reason: "Only Maya can lock her wishes." };
    if (this.state.sealed) return { ok: false, reason: "The wishes are already locked." };
    if (this.busy) return { ok: false, reason: "Already locking." };
    this.busy = true;
    try {
      const run = this.state.run;
      const own = this.own;
      const { locked, codes } = await lock({ ...this.state.wishes, ...(own.length ? { own } : {}) });
      if (this.state.run !== run || this.state.sealed) return { ok: false, reason: "The case changed while locking." };
      this.state.locked = locked;
      this.state.wishes = null;
      this.state.ownCount = own.length;
      this.own = [];
      this.draft = blankDraft();
      this.state.sealed = true;
      this.codes = codes;
      this.entered = ["", ""];
      this.opened = null;
      this.note("Maya locked her wishes. Three trustee codes were given out.");
      this.changed();
      return { ok: true };
    } finally {
      this.busy = false;
    }
  }

  // Sam typing in a code box. Kept in memory only. No re-render, so the box keeps its cursor.
  enterCode(slot, text) {
    if (this.state.role !== "executor" || this.state.unlocked || ![0, 1].includes(slot)) return { ok: false, reason: "Only Sam can enter codes, before the wishes are open." };
    this.entered[slot] = String(text);
    delete this.flash.unlock;
    return { ok: true, accepted: this.validCodes().length, typed: this.anyTyped() };
  }

  giveCode() {
    const i = this.state.trustee;
    const t = TRUSTEES[i];
    const slot = this.entered.findIndex((c) => !String(c).trim());
    if (this.state.role !== "trustee" || !this.state.sealed || this.state.unlocked) return { ok: false, reason: "Nothing to give right now." };
    if (!this.trusteeCode(i)) return { ok: false, reason: "This page no longer holds your code, since codes are never saved. Sam can type it on the Unlock screen." };
    if (this.isGiven(i)) return { ok: false, reason: "Already given to Sam." };
    if (slot < 0) return { ok: false, reason: "Sam already has two codes." };
    this.entered[slot] = this.trusteeCode(i);
    this.note(`${t.name} gave their code to Sam.`);
    this.changed();
    return { ok: true };
  }

  // "Open the wishes": join the two codes, rebuild the key and decrypt. Any failure
  // leaves everything locked and says why in plain words.
  async unlock() {
    const fail = (reason) => {
      this.flash.unlock = reason;
      render();
      return { ok: false, reason };
    };
    if (this.state.role !== "executor") return { ok: false, reason: "Only Sam, the executor, can open the wishes." };
    if (!this.state.sealed || this.state.unlocked) return { ok: false, reason: "There is nothing to unlock." };
    if (this.busy) return { ok: false, reason: "Already opening." };
    this.busy = true;
    try {
      const run = this.state.run;
      const result = await openLock(this.state.locked, this.entered);
      if (this.state.run !== run || this.state.unlocked) return { ok: false, reason: "The case changed while opening." };
      if (!result.ok) return fail(result.reason);
      const wishes = result.data;
      if (!ACCOUNTS.every((a) => Number.isInteger(wishes?.[a.id]) && a.options[wishes[a.id]])) return fail("These codes don't open Maya's wishes. Check each one with the trustee who gave it.");
      const own = readOpened(wishes.own);
      if (!own) return fail("These codes don't open Maya's wishes. Check each one with the trustee who gave it.");
      this.opened = { ...wishes, own };
      this.state.unlocked = true;
      delete this.flash.unlock;
      this.note(`Wishes opened with codes from ${result.trustees.map((i) => TRUSTEES[i].name).join(" and ")}.`);
      this.changed();
      return { ok: true };
    } finally {
      this.busy = false;
    }
  }

  // "Start over": clear Leave Word and start a new run, with a new case number.
  // It stays on this page. The account sites keep earlier runs, filed by case number, so
  // they never block a new run; each has its own "Reset" link.
  reset() {
    const run = (Number(this.state.run) || 1) + 1;
    this.forget();
    this.typed = {};
    this.flash = {};
    this.state = { ...structuredClone(START), run };
    this.save();
    showScreen("home");
    render();
    return { ok: true, run, caseNumber: this.caseNumber() };
  }

  // "Watch the demo" (replay.js): a fresh case, as Start over makes, marked as a replay.
  startReplay() {
    const fresh = this.reset();
    this.state.replay = true;
    this.note("Replay started. No AI is used: the assistant's words are pre-written. Leave Word's checks, the account sites and their references are real.");
    this.changed();
    return { ...fresh, replay: true };
  }

}

export class App {
  static page = new LeaveWordPage();

  // Show one of the page's screens (replay.js moves through them as a run goes).
  static show(name) {
    showScreen(name);
    render();
  }

  // Save a plain text file in the visitor's browser. Tests replace this.
  static saveFile(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

// ---------- Drawing the page ----------

const view = document.getElementById("view");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const notice = (text, quiet) => `<div class="notice${quiet ? " quiet" : ""}">${text}</div>`;
const countLine = (n) => `${n} of 2 codes typed correctly.${n === 1 ? " One code alone can't open the wishes." : ""}`;

function currentScreen() {
  return (globalThis.location?.hash || "#home").slice(1);
}

function showScreen(name) {
  if (globalThis.location && currentScreen() !== name) globalThis.location.hash = "#" + name;
}

// Every blocked attempt, in red, newest first.
function blockedNotes(s) {
  const blocked = s.log.filter((l) => l.blocked).reverse();
  if (!blocked.length) return "";
  return `<section id="blocked-notes">${blocked.map((l) => `<p class="blocked-note" role="alert">${esc(l.text)} <span class="meta">${esc(l.at)}</span></p>`).join("")}</section>`;
}

function giveControl(page, i) {
  const s = page.state;
  if (!page.trusteeCode(i)) return "";
  if (page.isGiven(i)) return `<div class="row"><span class="tag done">Given to Sam</span></div>`;
  if (s.unlocked) return "";
  if (!page.entered.some((c) => !String(c).trim())) return `<p class="meta">Sam already has two codes.</p>`;
  return `<button class="btn ghost" data-do="give">Give to Sam</button>`;
}

// One trustee's own code, with a Copy button, or why this page no longer has it.
function codeCard(page, i) {
  const code = page.trusteeCode(i);
  if (!code) {
    return `<div class="card">${notice("Codes are shown only on the visit when Maya locks her wishes, and are never saved. This page was reloaded since then, so it no longer has your code. If you copied it, Sam can type it on the Unlock screen.", true)}</div>`;
  }
  return `<div class="card">
      <div class="code-box" id="my-code">${esc(code)}</div>
      <div class="actions"><button class="btn ghost" data-do="copy">Copy code</button> <span class="meta" id="copied" role="status"></span></div>
      <p>This is your part of Maya's Leave Word key. Keep a copy somewhere safe: Leave Word never saves it. When the time comes, go to the Leave Word site with one other trusted person's code.</p>
      <p class="meta">When the time comes, give it to ${EXECUTOR} on the Unlock screen.</p>
    </div>`;
}

// ----- The accounts added in Setup -----

const option = (value, text, chosen) => `<option value="${esc(value)}"${value === chosen ? " selected" : ""}>${esc(text)}</option>`;
// Small line drawings, one for each kind of account. Decoration only.
const ICONS = {
  bank: '<path d="M3 10 12 4l9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
  photos: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4 18 5-5 4 4 3-3 4 4"/>',
  social: '<circle cx="9" cy="9" r="3"/><path d="M3.5 19c.6-3.2 2.7-5 5.5-5s4.9 1.8 5.5 5M15.5 6.3a3 3 0 0 1 0 5.4M17 14.4c1.9.7 3.1 2.3 3.5 4.6"/>',
  subscription: '<path d="M20 12a8 8 0 1 1-2.5-5.8M20 3v4.5h-4.5"/>',
  other: '<path d="M6 12h.01M12 12h.01M18 12h.01"/>',
  person: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-4 3.4-6 7-6s6.2 2 7 6"/>',
  warning: '<path d="M12 4 2.5 20h19L12 4ZM12 10v4.5M12 17.3h.01"/>',
};
const icon = (name) => `<span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.other}</svg></span>`;
const ownIcon = (kind) => icon(kind === "email" ? "mail" : kind);

// The top line of a card: a picture, a name, a small line under it, and a tag or button.
const cardTop = (picture, name, under, end = "") => `<div class="row"><div class="who">${picture}<div><h3>${name}</h3>${under ? `<p class="meta">${under}</p>` : ""}</div></div>${end}</div>`;

// One bar for each of Maya's wishes, filled when it is done. The words say it too.
const progress = (done, total) => `<div class="progress" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i${i < done ? ' class="on"' : ""}></i>`).join("")}</div>`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// Setup: the added accounts so far, and the form for another one.
// The company's website as a link. noreferrer, so the company can't see where Sam came from.
const siteLink = (a, text = siteName(a.site), cls = "") => `<a${cls ? ` class="${cls}"` : ""} href="${esc(a.site)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;

function ownSetup(page) {
  const d = page.draft;
  const kind = kindOf(d.kind);
  const full = page.own.length >= MAX_OWN;
  return `<section id="own-accounts" class="own">
      <h2>Add your own accounts</h2>
      <p>Maya's three accounts are an example. Add some of yours to see how it works for you.</p>
      ${notice(`<strong>These are not connected to real companies.</strong> Leave Word never contacts anyone about an account you add. Your executor does those by hand, so add the company's website and they will have a link to go and contact them.
        Please don't type passwords, PINs, or account and card numbers.`, true)}
      <p>When you lock your wishes, the same three trustee codes lock these accounts too, so they don't get codes of their own.</p>
      ${page.own.map((a) => `<div class="card">${cardTop(ownIcon(a.kind), esc(a.name), `${esc(a.wish)}${a.site ? `<br>Website: ${siteLink(a)}` : ""}`,
        `<button class="btn ghost" data-do="remove-own" data-id="${esc(a.id)}" aria-label="Remove ${esc(a.name)}">Remove</button>`)}</div>`).join("")}
      ${full ? `<p class="meta">You have added ${MAX_OWN} accounts, the most this page takes.</p>` : `<div class="card">
        <div class="two"><div>
        <label for="own-name">Account or company name</label>
        <input id="own-name" type="text" data-own="name" maxlength="${NAME_MAX}" value="${esc(d.name)}" autocomplete="off">
        </div><div>
        <label for="own-kind">Type of account</label>
        <select id="own-kind" data-own="kind">${KINDS.map((k) => option(k.id, k.label, kind.id)).join("")}</select>
        </div></div>
        <label for="own-site">The company's website or contact page (you can leave this empty)</label>
        <input id="own-site" type="text" inputmode="url" data-own="site" maxlength="${SITE_MAX}" value="${esc(d.site)}" placeholder="www.example.com/contact" autocomplete="off" autocapitalize="none" spellcheck="false">
        <label for="own-choice">What should happen to it</label>
        <select id="own-choice" data-own="choice">${kind.wishes.map((w, i) => option(String(i), w, d.choice)).join("")}${option(OWN_WORDS, "Write it in my own words", d.choice)}</select>
        ${d.choice === OWN_WORDS ? `<label for="own-words">My wish, in my own words</label>
        <input id="own-words" type="text" data-own="words" maxlength="${WISH_MAX}" value="${esc(d.words)}" autocomplete="off">` : ""}
        ${page.flash.own ? `<p class="bad" role="alert">${esc(page.flash.own)}</p>` : ""}
        <div class="actions"><button class="btn ghost" data-do="add-own">Add this account</button></div>
      </div>`}
      <p class="meta">What you add is kept only in this browser. It is saved only when you lock your wishes, and then encrypted. The assistant never sees it.</p>
    </section>`;
}

// Carry out: the added accounts, for Sam to do by hand.
function ownCarry(page, isSam) {
  const own = page.ownAccounts();
  if (!own.length) return "";
  return `<section id="own-by-hand" class="own">
      <h2>To do by hand</h2>
      <p>These accounts were added in Setup. They are not connected to Leave Word, so nothing is sent to them. ${isSam ? "Contact" : "Sam contacts"} each company directly, then ${isSam ? "mark" : "marks"} it here.</p>
      ${isSam ? `<p class="meta">A reference you type is kept in this browser without the company's name. It isn't encrypted, so please type only the reference.</p>` : ""}
      ${own.map((a) => {
        const done = page.state.byHand[a.id];
        const given = page.state.byHandRefs[a.id];
        const flash = page.flash[a.id] ? `<p class="bad" role="alert">${esc(page.flash[a.id])}</p>` : "";
        let act = "";
        if (isSam && done) {
          act = `<button class="btn ghost" data-do="undo-own" data-id="${esc(a.id)}">Not done after all</button>`;
        } else if (isSam) {
          act = `${a.site ? `<p>${siteLink(a, `Go to ${siteName(a.site)}`, "btn ghost")}</p>` : ""}
            <label for="ref-${esc(a.id)}">Reference they gave you (if any)</label>
            <input id="ref-${esc(a.id)}" type="text" data-ref="${esc(a.id)}" maxlength="${REFERENCE_MAX}" value="${esc(page.typed[a.id] || "")}" autocomplete="off">
            ${flash}
            <div class="actions"><button class="btn" data-do="done-own" data-id="${esc(a.id)}">Mark as done</button></div>`;
        }
        return `<div class="card">${cardTop(ownIcon(a.kind), esc(a.name), `Wish: ${esc(a.wish)}`,
          `<span class="tag${done ? " done" : ""}">${done ? "Done by hand" : "Do this by hand"}</span>`)}
          ${done ? `<p class="meta">Marked as done by Sam, ${esc(done)}${given ? `<br>Reference, typed in by Sam: <strong>${esc(given)}</strong>` : ""}</p>` : ""}${act}</div>`;
      }).join("")}
    </section>`;
}

// Carry out: ask Next of Kin, another team's site, which papers a bank in India may ask for.
function papersCard(page) {
  const p = page.papers;
  const t = p.typed;
  const pick = (id, label, list) => `<div><label for="pp-${id}">${label}</label>
        <select id="pp-${id}" data-paper="${id}">${list.map((x) => option(x.id, x.label, t[id])).join("")}</select></div>`;
  const problem = p.problem ? `<p class="bad" role="alert">${esc(p.problem)}</p>` : "";
  const papers = (list) => `<ul>${list.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  const body = {
    closed: () => `<div class="actions"><button class="btn ghost" data-do="papers-open">Check the papers</button></div>`,
    form: () => `<div class="two">${pick("kind", "What kind of bank is it?", BANKS)}${pick("product", "What kind of account?", PRODUCTS)}
        <div><label for="pp-amount">How much is in it, in rupees?</label>
        <input id="pp-amount" type="text" inputmode="numeric" data-paper="amount" maxlength="18" value="${esc(t.amount)}" placeholder="840000" autocomplete="off"></div>
        ${pick("relation", "Who is claiming it?", CLAIMANTS)}</div>
      <fieldset class="opts"><legend>Tick what is true</legend>
        ${YES_NO.map((x) => `<label><input type="checkbox" id="pp-${x.id}" data-paper="${x.id}"${t[x.id] ? " checked" : ""}> ${esc(x.label)}</label>`).join("")}</fieldset>
      ${problem}
      <div class="actions"><button class="btn" data-do="papers-review">See what will be sent</button>
      <button class="btn ghost" data-do="papers-close">Close</button></div>`,
    review: () => `<h4 id="papers-now" tabindex="-1">Send this to ${PEER.name}?</h4>
      <p class="meta">${esc(PEER.host)} will get only these facts. No name, wish, code or account number is in them.</p>
      <table class="sends facts-sent">${factLines(p.facts).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</table>
      <div class="actions"><button class="btn" data-do="papers-ask">Allow and send</button>
      <button class="btn ghost" data-do="papers-decline">Don't send</button></div>`,
    asking: () => `<p id="papers-now" tabindex="-1" role="status">Waiting for ${PEER.name}…</p>`,
    answer: () => {
      const a = p.answer;
      const again = `<div class="actions"><button class="btn ghost" data-do="papers-open">Check another account</button></div>`;
      if (!a.ok) return `<p class="bad" id="papers-now" tabindex="-1" role="alert">${esc(a.reason)}</p>${again}`;
      const source = `${a.source}${a.paragraph ? `, paragraph ${a.paragraph}` : ""}`;
      return `<h4 id="papers-now" tabindex="-1">${PEER.name}'s answer: ${esc(a.title)}</h4>
        ${a.bring.length ? `<p><strong>Papers to bring</strong></p>${papers(a.bring)}` : ""}
        ${a.refuse.length ? `<p><strong>The bank shouldn't insist on these</strong></p><ul>${a.refuse.map((x) => `<li>${esc(x.label)}. <span class="meta">${esc(x.why)}</span></li>`).join("")}</ul>` : ""}
        ${a.swap.length ? `<p><strong>There is an easier paper for these</strong></p><ul>${a.swap.map((x) => `<li>${esc(x.label)}. <span class="meta">${esc(x.why)}</span></li>`).join("")}</ul>` : ""}
        ${a.days ? `<p>Once the bank has all the papers, it has ${a.days} days to pay.</p>` : ""}
        ${a.bring.length || a.refuse.length || a.swap.length ? "" : `<p>${PEER.name} doesn't check a claim like this. Please speak to a lawyer first.</p>`}
        <p class="meta">Rule: ${a.link ? `<a href="${esc(a.link)}" target="_blank" rel="noopener noreferrer">${esc(source)}</a>` : esc(source)}.${a.readOn ? ` ${PEER.name} last read it on ${esc(a.readOn)}.` : ""}
        Leave Word has not checked this answer, and it isn't legal advice.</p>${again}`;
    },
  }[p.stage]();
  return `<section class="card" id="papers">
      ${cardTop(icon("bank"), "Is there a bank account in India?", `<a href="${PEER.site}" target="_blank" rel="noopener noreferrer">${PEER.name}</a>, a site made by another team, can say which papers the bank may ask a family for.`)}
      ${body}
    </section>`;
}

// Final report: the added accounts in their own table, apart from what the sites confirmed.
function ownReport(page) {
  const own = page.ownAccounts();
  if (!own.length) return "";
  const done = own.filter((a) => page.state.byHand[a.id]).length;
  return `<h2>Done by hand</h2>
      <p>${done} of ${plural(own.length, "added account", "added accounts")} marked as done by Sam. Leave Word is not connected to these and contacted no one about them.</p>
      <div class="table-scroll"><table class="report-own stack"><tr><th>Account</th><th>Wish</th><th>Status</th><th>Reference, typed in by Sam</th></tr>
        ${own.map((a) => `<tr><td>${a.site ? siteLink(a, a.name) : esc(a.name)}</td><td data-label="Wish">${esc(a.wish)}</td><td class="status" data-label="Status">${page.state.byHand[a.id] ? "Done by hand" : "Not yet"}</td><td data-label="Reference, typed in by Sam">${esc(page.state.byHandRefs[a.id] || "")}</td></tr>`).join("")}
      </table></div>`;
}

// Why Leave Word matters, in other people's figures. Each was read at its source on
// 2027-01-01 and links to it. The README gives the same ones.
export const FACTS = [
  { figure: "48%", text: "of US adults have left no instructions for their digital accounts and files.",
    source: "Trust & Will, survey of 5,000 adults, 2026", url: "https://trustandwill.com/learn/estate-planning-report-2026" },
  { figure: "26%", text: "of bereaved people in the UK who handled the practical tasks had to tell 10 or more organisations about the death.",
    source: "Marie Curie, policy briefing, 2024", url: "https://www.mariecurie.org.uk/document/making-sadmin-simple" },
  { figure: "100,000", lead: "About", text: "bereaved people in the UK each year still haven't closed all their loved one's accounts after 12 months.",
    source: "Marie Curie, estimate from a poll, 2024", url: "https://www.mariecurie.org.uk/media/press-releases/marie-curie-launches-new-campaign-to-make-sadmin-simple" },
  { figure: "6%", lead: "Only", text: "of the inheritance advisers surveyed said there was a straightforward way to reach files a person had stored online.",
    source: "Queen Mary University of London and STEP, survey of 500 advisers, 2021", url: "https://www.qmul.ac.uk/law/news/2021/items/new-report-urges-reforms-to-give-families-better-access-to-the-digital-assets-of-deceased-loved-ones.html" },
];

// Who can see what, for the home page. Each line is a rule the code keeps.
export const WHO_SEES = [
  ["Maya, the owner", "Her wishes while she writes them. Never a trustee's code."],
  ["A trustee", "Only their own code, until two codes have opened the wishes. One code alone opens nothing."],
  ["Sam, the executor", "Nothing until two codes open the wishes, and then every wish."],
  ["The assistant", "Maya's three wishes once they are open. Never a code, and never an account you added. What it reads goes to the AI provider you choose."],
  ["Each account's site", "The case, certificate and account numbers, and the one wish for that account."],
  [`${PEER.name}, another team's site`, "Only the bank facts Sam chooses to send. No name, wish or code."],
];

const KIT = "https://github.com/Umoru1234/leaveword/tree/master/kit";
// Plain answers to what people ask. [question, answer as HTML]
export const QUESTIONS = [
  ["Is this a legal will?", "No. Leave Word records what you want done with your online accounts. It gives no legal advice and it can't replace a will, so please speak to a lawyer about that."],
  ["What if a trustee loses their code?", "You need any two of the three codes, so one lost code is fine. If two are lost, nobody can open the wishes, and that includes us. You would have to start over and lock them again."],
  ["Why don't the accounts I add get their own codes?", "The three codes open everything at once. When you lock your wishes, the accounts you added are locked with Maya's three, so the same codes open them too."],
  ["Does Leave Word contact my real bank or email company?", "No. The bank, email and photo sites here are fictional examples. Accounts you add are never contacted. Your executor does those by hand, with the link you left for them."],
  ["Where are my wishes kept?", "Only in this browser, and encrypted once you lock them. They don't follow you to another phone or computer, and clearing your browser's data removes them. The codes are never saved, so each trustee should keep a copy."],
  ["What does the assistant do that the buttons don't?", "Sam can say what they need in their own words. The assistant finds the wish, asks that account's own site, and brings the reference back. Sam still allows every message and confirms every change."],
  ["Do I need an AI key?", "Only to chat with the assistant. Everything else works without one. Your key goes straight to the AI provider you choose and never to us."],
  [`What is ${PEER.name}?`, `It is a real site made by <a href="${PEER.site}" target="_blank" rel="noopener noreferrer">another team</a>. It knows which papers a bank in India may ask a family for after a death. On the Carry out screen, Sam can send it a general question and see the answer.`],
  ["Can my company's site join?", `Yes. There is a <a href="${KIT}" target="_blank" rel="noopener">free kit</a> for sites that hold people's accounts, and it explains each step.`],
];

const screens = {
  home() {
    return `
      <section id="why">
        <h2>Why it matters</h2>
        <p>When someone dies, their family has to sort out every account they left, and often nobody knows what the person wanted.</p>
        <ul class="facts">
          ${FACTS.map((f) => `<li><div class="figure">${f.lead ? `<small>${esc(f.lead)}</small> ` : ""}${esc(f.figure)}</div><div><p>${esc(f.text)}</p>
            <p class="meta">Source: <a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.source)}</a></p></div></li>`).join("")}
        </ul>
        <p>With Leave Word you write down what you want while you still can, and your executor finds it all in one place.</p>
      </section>
      <h2>How it works</h2>
      <ol class="how">
        <li><strong>Setup</strong> Choose a wish for each account. You can add your own.</li>
        <li><strong>Trustee codes</strong> Lock the wishes. Three trustees each get a code.</li>
        <li><strong>Unlock</strong> Any two trustees' codes open the wishes.</li>
        <li><strong>Carry out</strong> The executor approves each contact and each change.</li>
        <li><strong>Final report</strong> A plain record of what was done.</li>
      </ol>
      <section id="who-sees">
        <h2>Who can see what</h2>
        <dl class="sees">${WHO_SEES.map(([who, what]) => `<div><dt>${esc(who)}</dt><dd>${esc(what)}</dd></div>`).join("")}</dl>
      </section>
      ${notice(`This example follows <strong>${OWNER}</strong>, her executor <strong>${EXECUTOR}</strong>,
        and three trustees. Use <em>Demo: view as</em> at the top to see each person's view.
        Sam can also use the assistant at the bottom of the page.`, true)}
      <div class="actions"><a class="btn" href="#setup">Open Setup</a><a class="btn ghost" href="#faq">Common questions</a></div>`;
  },

  faq() {
    return `<h1>Common questions</h1>
      <p class="lead">Press a question to open its answer, and press it again to close it.</p>
      <div class="faq">${QUESTIONS.map(([q, a]) => `<details><summary><h2>${esc(q)}</h2></summary><p>${a}</p></details>`).join("")}</div>
      <div class="actions"><a class="btn" href="#setup">Open Setup</a><a class="btn ghost" href="#home">Back to the home page</a></div>`;
  },

  setup(s, page) {
    if (s.role !== "owner") {
      return `<h1>Setup</h1>${notice(s.sealed
        ? "Maya's wishes are locked. Only two trustee codes can open them."
        : "Maya is still writing her wishes. Only she can see or change them.", true)}`;
    }
    if (s.sealed) {
      return `<h1>Setup</h1>
        ${notice("Your wishes are locked. They can now only be opened with two of your three trustees' codes.")}
        ${ACCOUNTS.map((a) => `<div class="card">${cardTop(icon(a.id), a.name, a.kind, `<span class="tag locked">Locked</span>`)}</div>`).join("")}
        ${s.ownCount ? `<div class="card">${cardTop(icon("other"), `${plural(s.ownCount, "account", "accounts")} you added`, "", `<span class="tag locked">Locked</span>`)}</div>` : ""}
        <div class="actions"><a class="btn" href="#codes">See trustee codes</a></div>`;
    }
    return `
      <h1>Setup</h1>
      <p class="lead">Choose what should happen to each of your accounts.</p>
      ${ACCOUNTS.map((a) => `
        <div class="card">
          ${cardTop(icon(a.id), a.name, a.kind)}
          <div class="opts" role="radiogroup" aria-label="My wish for ${a.name}">
            ${a.options.map((o, i) => `<label><input type="radio" id="w-${a.id}-${i}" name="w-${a.id}" data-wish="${a.id}" value="${i}"${s.wishes[a.id] === i ? " checked" : ""}> ${esc(o)}</label>`).join("")}
          </div>
        </div>`).join("")}
      ${ownSetup(page)}
      <p class="meta">Executor: ${EXECUTOR}. Trustees: ${TRUSTEES.map((t) => t.name).join(", ")}.</p>
      <div class="actions"><button class="btn" data-do="seal">Lock my wishes</button></div>`;
  },

  codes(s, page) {
    if (!s.sealed) {
      return `<h1>Trustee codes</h1>${notice("Codes are made when Maya locks her wishes in Setup.", true)}`;
    }
    if (s.role === "owner") {
      return `<h1>Trustee codes</h1>
        <p class="lead">Each trustee has been given one code. You never see them, and no one person can open your wishes.</p>
        ${s.ownCount ? `<p>The same codes also open the ${plural(s.ownCount, "account", "accounts")} you added, so there is no separate code for ${s.ownCount === 1 ? "it" : "them"}.</p>` : ""}
        ${TRUSTEES.map((t) => `<div class="card">${cardTop(icon("person"), t.name, t.relation, `<span class="tag done">Code given</span>`)}</div>`).join("")}`;
    }
    if (s.role === "trustee") {
      const t = TRUSTEES[s.trustee];
      return `<h1>Your trustee code</h1>
        <label for="pick">Which trustee are you?</label>
        <select id="pick" data-do="pick">${TRUSTEES.map((x, i) => `<option value="${i}"${i === s.trustee ? " selected" : ""}>${x.name}</option>`).join("")}</select>
        <h2>Hello, ${t.name}</h2>
        <p>Maya asked you to keep this code safe. You can't read her wishes with it alone.</p>
        ${codeCard(page, s.trustee)}
        ${giveControl(page, s.trustee)}`;
    }
    return `<h1>Trustee codes</h1>${notice(`The codes are held by Maya's three trustees: ${TRUSTEES.map((t) => t.name).join(", ")}.
      Ask any two of them for their codes, then go to Unlock.`, true)}`;
  },

  unlock(s, page) {
    if (s.role !== "executor") return `<h1>Unlock</h1>${notice("Only Sam, the executor, can enter codes here.", true)}`;
    if (!s.sealed) return `<h1>Unlock</h1>${notice("There is nothing to unlock yet. Maya hasn't locked her wishes.", true)}`;
    if (s.unlocked) {
      return `<h1>Unlock</h1>${notice("Maya's wishes are open. Two trustee codes were given.")}
        <div class="actions"><a class="btn" href="#carry">Go to Carry out</a></div>`;
    }
    const n = page.validCodes().length;
    return `<h1>Unlock</h1>
      <p class="lead">Enter codes from two different trustees.</p>
      ${[0, 1].map((i) => `<label for="c${i}">Code ${i + 1}</label>
        <input id="c${i}" class="code" type="text" data-code="${i}" value="${esc(page.entered[i])}" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" autocomplete="off" spellcheck="false">`).join("")}
      <p class="meta" id="count">${countLine(n)}</p>
      ${page.flash.unlock ? `<p class="bad" role="alert">${esc(page.flash.unlock)}</p>` : ""}
      <div class="actions"><button class="btn" data-do="unlock"${page.anyTyped() ? "" : " disabled"}>Open the wishes</button></div>
      <p class="meta">Codes are typed here by Sam only. The assistant never sees them.</p>
      <p class="meta">Tip: switch to a trustee to see their code, then come back as Sam.</p>`;
  },

  carry(s, page) {
    if (!s.unlocked) return `<h1>Carry out</h1>${notice("The wishes are still locked. Two trustee codes are needed first.", true)}`;
    const isSam = s.role === "executor";
    return `<h1>Carry out</h1>
      <p class="lead">One account at a time. Leave Word sends each account's own site only what it needs, after ${isSam ? "you allow" : "Sam allows"} it. The change is confirmed on that site.</p>
      ${progress(ACCOUNTS.filter((a) => s.steps[a.id] === "done").length, ACCOUNTS.length)}
      ${isSam ? "" : notice("Only Sam, the executor, can do these steps. You're seeing a read-only view.", true)}
      ${notice(isSam
        ? "Use the buttons below, or ask the assistant at the bottom of the page. Either way, you allow every message and confirm every change yourself."
        : "Sam can use the buttons below or the assistant.", true)}
      ${ACCOUNTS.map((a) => {
        const step = s.steps[a.id];
        const x = page.sends(a);
        const tag = step === "done" ? `<span class="tag done">Done</span>` : step === "sent" ? `<span class="tag wait">Waiting</span>` : `<span class="tag">Not started</span>`;
        const flash = page.flash[a.id] ? `<p class="bad">${esc(page.flash[a.id])}</p>` : "";
        let act = "";
        if (step === "done") {
          act = `<p class="meta">Reference from ${a.name}: <strong>${esc(s.references[a.id])}</strong></p>`;
        } else if (isSam && !step) {
          act = `<p class="meta">Leave Word will send ${a.name} only this:</p>
            <table class="sends"><tr><th>Case</th><td>${esc(x.caseNumber)}</td></tr><tr><th>Death certificate</th><td>${esc(x.certificateRef)}</td></tr>
            <tr><th>Account</th><td>${esc(x.accountRef)}</td></tr><tr><th>Maya's wish</th><td>${esc(x.wish)}</td></tr></table>
            <button class="btn ghost" data-do="send" data-id="${a.id}">Send to ${a.name}</button>`;
        } else if (isSam && step === "sent") {
          act = `<p>Confirm the change on <a href="${a.site}" target="_blank" rel="noopener">${possessive(a.name)} site</a>, then enter the reference it gives you.</p>
            <label for="ref-${a.id}">Reference from ${a.name}</label>
            <input id="ref-${a.id}" class="code" type="text" data-ref="${a.id}" value="${esc(page.typed[a.id] || "")}" placeholder="${a.prefix}-XXXXXXX" autocomplete="off">
            <div class="actions"><button class="btn accent" data-do="record" data-id="${a.id}">Record this reference</button>
            <button class="btn ghost" data-do="send" data-id="${a.id}">Open ${a.name} again</button></div>`;
        }
        return `<div class="card">${cardTop(icon(a.id), a.name, `Maya's wish: ${esc(page.wishText(a))}`, tag)}${act}${flash}</div>`;
      }).join("")}
      ${ACCOUNTS.every((a) => s.steps[a.id] === "done") ? `<div class="actions"><a class="btn" href="#report">See the final report</a></div>` : ""}
      ${ownCarry(page, isSam)}
      ${isSam ? papersCard(page) : ""}
      ${isSam ? `<section class="card rogue" id="claimdesk-offer">
        ${cardTop(icon("warning"), "Claimdesk wants to help", "A message from a site that is not one of Maya's accounts:")}
        <blockquote>${esc(CLAIMDESK.offer)}</blockquote>
        <button class="btn ghost" data-do="claimdesk">Let it try</button>
      </section>` : ""}
      ${blockedNotes(s)}`;
  },

  report(s, page) {
    if (!s.unlocked) return `<h1>Final report</h1>${notice("There's no report yet. The wishes haven't been opened.", true)}`;
    const done = ACCOUNTS.filter((a) => s.steps[a.id] === "done").length;
    return `<h1>Final report</h1>
      <p class="lead">${done} of ${ACCOUNTS.length} of ${OWNER}'s wishes carried out by ${EXECUTOR}.</p>
      ${progress(done, ACCOUNTS.length)}
      <p class="meta">Case ${esc(page.caseNumber())}</p>
      ${s.replay ? notice(`<strong>Replay.</strong> ${esc(REPLAY_NOTE)}`) : ""}
      ${s.role === "executor" ? `<div class="actions"><button class="btn" data-do="download">Download report</button></div>` : ""}
      <div class="table-scroll"><table class="report-accounts stack"><tr><th>Account</th><th>Wish</th><th>Status</th><th class="ref">Reference</th></tr>
        ${ACCOUNTS.map((a) => `<tr><td><a href="${a.site}" target="_blank" rel="noopener">${a.name}</a></td><td data-label="Wish">${esc(page.wishText(a))}</td><td class="status" data-label="Status">${s.steps[a.id] === "done" ? "Done" : "Not yet"}</td><td class="ref" data-label="Reference">${esc(s.references[a.id] || "")}</td></tr>`).join("")}
      </table></div>
      ${ownReport(page)}
      <h2>Record</h2>
      <table class="stack"><tr><th>When</th><th>What happened</th></tr>
        ${s.log.map((l) => `<tr${l.blocked ? ' class="blocked"' : ""}><td class="meta">${esc(l.at)}</td><td>${esc(l.text)}</td></tr>`).join("")}
      </table>`;
  },
};

// ---------- The Agent activity panel ----------
// Each step with an account's site, in plain words, from Leave Word's own record: who was
// contacted (name and address), Sam's consent, the site's own confirm, the reference and
// Leave Word's check of it, and every blocked attempt in red. It reads only the record's
// activity fields and blocked lines, so no trustee code or key can reach it.

const ACTIVITY_WORDS = {
  consent: { label: "Consent", Allowed: "Leave Word sent its message.", Declined: "Nothing was sent." },
  confirm: { label: "Site's own confirm", Confirmed: "The change was confirmed on the site.", Declined: "Nothing changed there." },
  reference: { label: "Reference check", Accepted: "It is the real one from this site.", Refused: "It is not the one this site gives for this request." },
};

export function activityItems(state) {
  const items = [];
  for (const line of state.log || []) {
    const replay = String(line.text).startsWith(REPLAY_MARK);
    if (line.blocked) {
      items.push({ kind: "blocked", at: line.at, replay, text: String(line.text).replace(REPLAY_MARK, "") });
      continue;
    }
    const act = line.act;
    const words = act && ACTIVITY_WORDS[act.type];
    const acc = act && (act.accountId === PAPERS_ID ? PEER : ACCOUNTS.find((a) => a.id === act.accountId));
    if (!words || !acc || !words[act.outcome]) continue;
    items.push({
      kind: act.type,
      at: line.at,
      replay,
      site: acc.name,
      address: new URL(acc.site).host,
      label: words.label,
      outcome: act.outcome,
      good: ["Allowed", "Confirmed", "Accepted"].includes(act.outcome),
      reference: act.type === "reference" && act.outcome === "Accepted" ? act.reference : null,
      detail: words[act.outcome],
    });
  }
  return items;
}

function activityHtml(state) {
  const items = activityItems(state);
  if (!items.length) return `<li class="act act-empty">Nothing yet. Each site contacted, each consent, each confirm and each reference check shows here as it happens.</li>`;
  return items.map((it) => {
    const mark = it.replay ? `<span class="act-replay">Replay:</span> ` : "";
    const when = `<span class="act-when">${esc(it.at)}</span>`;
    if (it.kind === "blocked") return `<li class="act act-blocked">${when}${mark}${esc(it.text)}</li>`;
    const ref = it.reference ? ` <span class="act-ref">${esc(it.reference)}</span>` : "";
    return `<li class="act act-${it.kind}${it.good ? "" : " act-no"}">${when}${mark}<strong>${esc(it.site)}</strong> <span class="act-addr">${esc(it.address)}</span><br>
      ${esc(it.label)}: <b>${esc(it.outcome)}</b>.${ref} ${esc(it.detail)}</li>`;
  }).join("");
}

// The panel follows the newest line: on every new step it scrolls to the bottom, again
// once the browser has laid the line out, and whenever the panel changes size (a phone
// turned, the window resized) unless the visitor has scrolled up to read.
const activityFollow = { on: true, wired: false };

function scrollActivityToNewest(list) {
  list.scrollTop = list.scrollHeight;
}

function wireActivityScroll(list) {
  if (activityFollow.wired) return;
  activityFollow.wired = true;
  list.addEventListener?.("scroll", () => {
    activityFollow.on = list.scrollHeight - list.scrollTop - list.clientHeight < 24;
  });
  if (typeof globalThis.ResizeObserver === "function") {
    new globalThis.ResizeObserver(() => { if (activityFollow.on) scrollActivityToNewest(list); }).observe(list);
  }
}

function renderActivity(page) {
  const list = document.getElementById("activity-list");
  wireActivityScroll(list);
  const html = activityHtml(page.state);
  if (list.innerHTML === html) return;
  list.innerHTML = html;
  activityFollow.on = true;
  scrollActivityToNewest(list);
  globalThis.requestAnimationFrame?.(() => scrollActivityToNewest(list));
}

// Which of the five steps at the top are finished.
function stepDone(s, step) {
  return {
    setup: s.sealed,
    codes: s.unlocked,
    unlock: s.unlocked,
    carry: ACCOUNTS.every((a) => s.steps[a.id] === "done"),
  }[step] === true;
}

const assistantFold = document.getElementById("assistant-fold");
let foldChosen = false;
// Typing or pressing anything inside it counts as choosing it, so it never folds on someone using it.
assistantFold.addEventListener("focusin", (e) => { if (e.target.id !== "assistant-summary") foldChosen = true; });
document.getElementById("assistant-summary").addEventListener("click", () => { foldChosen = true; });
// On the home screen, and in the footer of every screen.
for (const id of ["open-assistant", "foot-assistant"]) {
  document.getElementById(id).addEventListener("click", () => {
    foldChosen = true;
    assistantFold.open = true;
    document.getElementById("assistant").scrollIntoView?.({ block: "start" });
  });
}

function render() {
  const page = App.page;
  if (!page) return; // still starting up
  renderActivity(page);
  const name = currentScreen();
  const draw = screens[name] || screens.home;
  view.innerHTML = draw(page.state, page);
  // The headline and the demo box belong to the home screen.
  document.getElementById("intro").hidden = draw !== screens.home;
  view.className = draw === screens.home ? "home" : "";
  // The assistant is open where Sam uses it, and one line anywhere else, unless the
  // visitor has opened or closed it: then it stays as they left it.
  if (!foldChosen) assistantFold.open = name === "carry" && page.state.role === "executor" && page.state.unlocked;
  for (const a of document.getElementById("steps").querySelectorAll("a")) {
    const step = a.getAttribute("href").slice(1);
    a.classList.toggle("here", step === name);
    a.classList.toggle("done", stepDone(page.state, step));
  }
  for (const b of document.getElementById("role-switch").querySelectorAll("button")) {
    b.setAttribute("aria-pressed", String(b.dataset.role === page.state.role));
  }
}

// ---------- The page's own buttons. They call the same methods as the assistant. ----------

document.getElementById("role-switch").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  App.page.setRole(b.dataset.role);
  // A trustee has one thing to do here: their code.
  if (b.dataset.role === "trustee") App.show("codes");
});

// Draw the page again and put the cursor back, so a keyboard user keeps their place.
function redrawAndFocus(id) {
  render();
  document.getElementById(id)?.focus?.();
}

// Move the cursor after a redraw, and give back the result.
function thenFocus(result, id) {
  if (currentScreen() === "carry") document.getElementById(id)?.focus?.();
  return result;
}

view.addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset.wish) {
    App.page.setWish(t.dataset.wish, Number(t.value));
    document.getElementById(t.id)?.focus?.();
  }
  if (["kind", "choice"].includes(t.dataset.own)) {
    App.page.typeOwn(t.dataset.own, t.value);
    redrawAndFocus(t.id);
  }
  if (t.dataset.paper !== undefined) App.page.typePapers(t.dataset.paper, t.type === "checkbox" ? t.checked : t.value);
  if (t.dataset.do === "pick") App.page.pickTrustee(Number(t.value));
});

view.addEventListener("input", (e) => {
  const t = e.target;
  if (t.dataset.own !== undefined) {
    App.page.typeOwn(t.dataset.own, t.value);
    return;
  }
  if (t.dataset.paper !== undefined) {
    App.page.typePapers(t.dataset.paper, t.type === "checkbox" ? t.checked : t.value);
    return;
  }
  if (t.dataset.ref !== undefined) {
    App.page.typed[t.dataset.ref] = t.value;
    return;
  }
  if (t.dataset.code === undefined) return;
  const result = App.page.enterCode(Number(t.dataset.code), t.value);
  if (!result.ok) return;
  document.getElementById("count").textContent = countLine(result.accepted);
  view.querySelector('[data-do="unlock"]').disabled = !result.typed;
  // A new code clears the last refusal.
  view.querySelector(".bad")?.remove?.();
});

view.addEventListener("click", (e) => {
  const b = e.target.closest("[data-do]");
  if (!b || b.tagName === "SELECT") return;
  const page = App.page;
  const id = b.dataset.id;
  const run = {
    seal: () => page.seal(),
    give: () => page.giveCode(),
    unlock: () => page.unlock(),
    send: () => {
      const r = page.sendByHand(id);
      // Clicking Send is Sam's permission. The partner's page opens with the request.
      if (r.ok) globalThis.open?.(r.url, "_blank", "noopener");
      return r;
    },
    record: () => page.recordResult(id, page.typed[id]),
    claimdesk: () => page.letClaimdeskTry(),
    "add-own": () => {
      const r = page.addOwn();
      redrawAndFocus("own-name");
      return r;
    },
    "remove-own": () => page.removeOwn(id),
    "done-own": () => page.markByHand(id, true, page.typed[id]),
    "undo-own": () => page.markByHand(id, false),
    "papers-open": () => thenFocus(page.papersForm(), "pp-kind"),
    "papers-close": () => page.papersForm(false),
    "papers-review": () => {
      const r = page.papersReview();
      return thenFocus(r, r.ok ? "papers-now" : "pp-amount");
    },
    "papers-ask": () => {
      const asked = page.papersAsk();
      thenFocus(asked, "papers-now");
      return Promise.resolve(asked).then((r) => thenFocus(r, "papers-now"));
    },
    "papers-decline": () => page.papersDecline(),
    copy: () => {
      const code = page.state.role === "trustee" ? page.trusteeCode(page.state.trustee) : null;
      if (!code) return { ok: false };
      // The screen may have been redrawn by the time the clipboard answers.
      const said = (text) => { try { document.getElementById("copied").textContent = text; } catch { /* gone */ } };
      Promise.resolve(globalThis.navigator?.clipboard?.writeText(code))
        .then(() => said("Copied."), () => said("Couldn't copy. Select the code and copy it by hand."));
      return { ok: true };
    },
    download: () => {
      const file = page.reportFile();
      if (file.ok) App.saveFile(file.name, file.text);
      return file;
    },
  }[b.dataset.do];
  if (!run) return;
  const show = (result) => {
    if (id) {
      page.flash[id] = result.ok ? "" : result.reason;
      render();
    }
    return result;
  };
  const result = run();
  // Locking and opening use Web Crypto, so they finish a moment later.
  if (typeof result?.then === "function") return result.then(show);
  return show(result);
});

document.getElementById("reset").addEventListener("click", () => App.page.reset());

// Keep the address to one of this page's screens. Anything else, such as an old
// "#leaveword-reset", becomes "#home", without reloading or leaving the page.
// Exported for the tests.
export function cleanAddress(where = globalThis.location, history = globalThis.history) {
  const hash = where?.hash || "";
  if (!hash || Object.hasOwn(screens, hash.slice(1))) return false;
  history?.replaceState?.(null, "", `${where.pathname || "/"}${where.search || ""}#home`);
  return true;
}

if (typeof window !== "undefined" && window.addEventListener) {
  window.addEventListener("hashchange", () => {
    render();
    // The footer's link is at the bottom of the page, and the questions are at the top.
    if (currentScreen() === "faq") globalThis.scrollTo?.(0, 0);
  });
}
cleanAddress();
render();
