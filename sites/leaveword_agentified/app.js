// Leave Word demo, with an assistant. Plain JavaScript, no frameworks.
// The page's own buttons and the assistant's site actions (site-actions.js) call the same
// methods on App.page, so both follow one set of rules. Every rule lives here, in code:
// the AI model cannot get round it.
// Everything is saved in this browser only (localStorage). The codes are pretend:
// real 2-of-3 locking comes later.

// ---------- Made-up people and accounts ----------

const OWNER = "Maya Lindqvist";
const EXECUTOR = "Sam Okafor";
const CODES_NEEDED = 2;

const TRUSTEES = [
  { name: "Priya Shah", relation: "Maya's sister", code: "K7QF-2M9D" },
  { name: "Tom Reyes", relation: "old friend", code: "R4XA-8LTC" },
  { name: "Ines Moreau", relation: "family lawyer", code: "W2HN-5PZE" },
];

const ACCOUNTS = [
  {
    id: "bank", name: "Fernhill Bank", kind: "Bank",
    options: [
      "Open the bank's claim so my executor can settle my account",
      "Freeze the account until my executor contacts the bank",
    ],
  },
  {
    id: "mail", name: "Postwell Mail", kind: "Email",
    options: [
      "Send my goodbye note to my contacts, then close the inbox",
      "Close the inbox quietly",
      "Keep the inbox for one year, then close it",
    ],
  },
  {
    id: "photos", name: "Lumen Photos", kind: "Photos",
    options: [
      "Give a full copy to Priya, then close the account",
      "Turn the account into a memorial album",
      "Delete everything",
    ],
  },
];

const START = {
  role: "owner",
  trustee: 0,
  wishes: { bank: 0, mail: 0, photos: 0 },
  sealed: false,
  entered: ["", ""],
  unlocked: false,
  steps: {},          // per account: "allowed" (contact allowed), then "done"
  log: [],            // what happened, for the final report
};

const STEP_WORDS = {
  undefined: "Not started",
  allowed: "Contact allowed, change not confirmed yet",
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
    this.state = this.load();
  }

  load() {
    try {
      const saved = JSON.parse(this.storage?.getItem("leaveword") ?? "null");
      return { ...structuredClone(START), ...(saved || {}) };
    } catch {
      return structuredClone(START);
    }
  }

  save() { this.storage?.setItem("leaveword", JSON.stringify(this.state)); }
  note(text) { this.state.log.push({ at: new Date().toLocaleString(), text }); }
  changed() { this.save(); render(); }

  static accountIds() { return ACCOUNTS.map((a) => a.id); }
  account(id) { return ACCOUNTS.find((a) => a.id === id); }
  wishText(acc) { return acc.options[this.state.wishes[acc.id]]; }
  who() {
    const s = this.state;
    return s.role === "owner" ? "Maya" : s.role === "executor" ? "Sam" : TRUSTEES[s.trustee].name;
  }

  // Which trustees' codes are in Sam's two boxes. The same code twice counts once.
  validCodes() {
    const hits = this.state.entered
      .map((c) => TRUSTEES.findIndex((t) => t.code === String(c).trim().toUpperCase()))
      .filter((i) => i >= 0);
    return [...new Set(hits)];
  }

  // A code counts as given while it sits in one of Sam's code boxes.
  isGiven(t) { return this.state.entered.some((c) => String(c).trim().toUpperCase() === t.code); }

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
      return { ok: false, reason: `Only ${EXECUTOR}, the executor, can do this. Switch to Sam with "Playing as" at the top of the page.` };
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
    };
  }

  report() {
    const gate = this.gate();
    if (!gate.ok) return gate;
    const done = ACCOUNTS.filter((a) => this.state.steps[a.id] === "done").length;
    return {
      ok: true,
      summary: `${done} of ${ACCOUNTS.length} of ${OWNER}'s wishes carried out by ${EXECUTOR}.`,
      accounts: ACCOUNTS.map((a) => this.accountView(a)),
      record: this.state.log.map((l) => ({ when: l.at, what: l.text })),
    };
  }

  // ----- Step 1 for each account: Sam allows contact with its site. -----

  checkContact(id) {
    const gate = this.gate();
    if (!gate.ok) return gate;
    const acc = this.account(id);
    if (!acc) return { ok: false, reason: `There is no account called ${id}.`, field: "accountId" };
    const step = this.state.steps[id];
    if (step === "done") return { ok: false, reason: `Maya's wish for ${acc.name} has already been carried out.`, field: "accountId" };
    if (step === "allowed") return { ok: false, reason: `Sam has already allowed contact with ${acc.name}. The next step is to carry out the wish.`, field: "accountId" };
    return { ok: true, account: acc.name, wish: this.wishText(acc) };
  }

  requestContact(id) {
    const check = this.checkContact(id);
    if (!check.ok) return check;
    this.state.steps[id] = "allowed";
    this.note(`${this.who()} allowed contact with ${check.account}.`);
    this.changed();
    showScreen("carry");
    return { ok: true, accountId: id, account: check.account, step: STEP_WORDS.allowed, nextStep: "carry_out_wish" };
  }

  // ----- Step 2 for each account: Sam confirms carrying out Maya's own wish. -----
  // The wish always comes from Maya's locked Setup. Nobody can pass in a different one.

  checkCarryOut(id) {
    const gate = this.gate();
    if (!gate.ok) return gate;
    const acc = this.account(id);
    if (!acc) return { ok: false, reason: `There is no account called ${id}.`, field: "accountId" };
    const step = this.state.steps[id];
    if (step === "done") return { ok: false, reason: `Maya's wish for ${acc.name} has already been carried out.`, field: "accountId" };
    if (step !== "allowed") return { ok: false, reason: `Sam has not allowed contact with ${acc.name} yet. Ask to contact it first.`, field: "accountId" };
    return { ok: true, account: acc.name, wish: this.wishText(acc) };
  }

  carryOut(id) {
    const check = this.checkCarryOut(id);
    if (!check.ok) return check;
    this.state.steps[id] = "done";
    this.note(`${this.who()} confirmed at ${check.account}: ${check.wish}.`);
    this.changed();
    showScreen("carry");
    return {
      ok: true,
      accountId: id,
      account: check.account,
      wishCarriedOut: check.wish,
      step: STEP_WORDS.done,
      note: "Demo only: the account's own site is not connected yet, so nothing outside this page changed.",
      accountsLeft: ACCOUNTS.filter((a) => this.state.steps[a.id] !== "done").map((a) => a.name),
      nextStep: "ask Sam whether to move to the next account",
    };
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

  seal() {
    if (this.state.role !== "owner") return { ok: false, reason: "Only Maya can lock her wishes." };
    if (this.state.sealed) return { ok: false, reason: "The wishes are already locked." };
    this.state.sealed = true;
    this.note("Maya locked her wishes. Three trustee codes were given out.");
    this.changed();
    return { ok: true };
  }

  // Sam typing in a code box. No re-render, so the box keeps its cursor.
  enterCode(slot, text) {
    if (this.state.role !== "executor" || this.state.unlocked || ![0, 1].includes(slot)) return { ok: false, reason: "Only Sam can enter codes, before the wishes are open." };
    this.state.entered[slot] = String(text);
    this.save();
    return { ok: true, accepted: this.validCodes().length };
  }

  giveCode() {
    const t = TRUSTEES[this.state.trustee];
    const slot = this.state.entered.findIndex((c) => !String(c).trim());
    if (this.state.role !== "trustee" || !this.state.sealed || this.state.unlocked) return { ok: false, reason: "Nothing to give right now." };
    if (this.isGiven(t)) return { ok: false, reason: "Already given to Sam." };
    if (slot < 0) return { ok: false, reason: "Sam already has two codes." };
    this.state.entered[slot] = t.code;
    this.note(`${t.name} gave their code to Sam.`);
    this.changed();
    return { ok: true };
  }

  unlock() {
    if (this.state.role !== "executor") return { ok: false, reason: "Only Sam, the executor, can open the wishes." };
    if (!this.state.sealed || this.state.unlocked) return { ok: false, reason: "There is nothing to unlock." };
    const found = this.validCodes();
    if (found.length < CODES_NEEDED) return { ok: false, reason: "One code alone can't open the wishes." };
    this.state.unlocked = true;
    this.note(`Wishes opened with codes from ${found.map((i) => TRUSTEES[i].name).join(" and ")}.`);
    this.changed();
    return { ok: true };
  }

  reset() {
    this.state = structuredClone(START);
    this.save();
    showScreen("home");
    render();
    return { ok: true };
  }
}

export class App {
  static page = new LeaveWordPage();
}

// ---------- Drawing the page ----------

const view = document.getElementById("view");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const notice = (text, quiet) => `<div class="notice${quiet ? " quiet" : ""}">${text}</div>`;
const countLine = (n) => `${n} of 2 codes accepted.${n === 1 ? " One code alone can't open the wishes." : ""}`;

function currentScreen() {
  return (globalThis.location?.hash || "#home").slice(1);
}

function showScreen(name) {
  if (globalThis.location && currentScreen() !== name) globalThis.location.hash = "#" + name;
}

function giveControl(page, t) {
  const s = page.state;
  if (page.isGiven(t)) return `<div class="row"><span class="tag done">Given to Sam</span></div>`;
  if (s.unlocked) return "";
  if (!s.entered.some((c) => !String(c).trim())) return `<p class="meta">Sam already has two codes.</p>`;
  return `<button class="btn ghost" data-do="give">Give to Sam</button>`;
}

const screens = {
  home() {
    return `
      <h1>Decide what happens to your online life.</h1>
      <p class="lead">Leave Word keeps your wishes for each account under lock.
      Three people you trust each hold one code. Any two codes open your wishes. One code alone cannot.</p>
      <p>When the time comes, your executor carries out each wish, one account at a time.
      Nothing is contacted without permission, and nothing changes without their say-so.</p>
      <h2>How it works</h2>
      <table>
        <tr><th>1</th><td><strong>Setup.</strong> Choose a wish for each account.</td></tr>
        <tr><th>2</th><td><strong>Trustee codes.</strong> Lock the wishes. Three trustees each get a code.</td></tr>
        <tr><th>3</th><td><strong>Unlock.</strong> Any two trustees' codes open the wishes.</td></tr>
        <tr><th>4</th><td><strong>Carry out.</strong> The executor approves each contact and each change.</td></tr>
        <tr><th>5</th><td><strong>Final report.</strong> A plain record of what was done.</td></tr>
      </table>
      ${notice(`This demo follows <strong>${OWNER}</strong>, her executor <strong>${EXECUTOR}</strong>,
        and three trustees. Use <em>Playing as</em> at the top to see each person's view.
        Sam can also use the assistant at the bottom of the page.`, true)}
      <div class="actions"><a class="btn" href="#setup">Begin with Setup</a></div>`;
  },

  setup(s) {
    if (s.role !== "owner") {
      return `<h1>Setup</h1>${notice(s.sealed
        ? "Maya's wishes are locked. Only two trustee codes can open them."
        : "Maya is still writing her wishes. Only she can see or change them.", true)}`;
    }
    if (s.sealed) {
      return `<h1>Setup</h1>
        ${notice("Your wishes are locked. They can now only be opened with two of your three trustees' codes.")}
        ${ACCOUNTS.map((a) => `<div class="card"><div class="row"><h3>${a.name}</h3><span class="tag locked">Locked</span></div>
          <p class="meta">${a.kind}</p></div>`).join("")}
        <div class="actions"><a class="btn" href="#codes">See trustee codes</a></div>`;
    }
    return `
      <h1>Setup</h1>
      <p class="lead">Choose what should happen to each of your accounts.</p>
      ${ACCOUNTS.map((a) => `
        <div class="card">
          <h3>${a.name}</h3><p class="meta">${a.kind}</p>
          <label for="w-${a.id}">My wish</label>
          <select id="w-${a.id}" data-wish="${a.id}">
            ${a.options.map((o, i) => `<option value="${i}"${s.wishes[a.id] === i ? " selected" : ""}>${esc(o)}</option>`).join("")}
          </select>
        </div>`).join("")}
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
        ${TRUSTEES.map((t) => `<div class="card"><div class="row"><div><h3>${t.name}</h3><p class="meta">${t.relation}</p></div>
          <span class="tag done">Code given</span></div></div>`).join("")}`;
    }
    if (s.role === "trustee") {
      const t = TRUSTEES[s.trustee];
      return `<h1>Your trustee code</h1>
        <label for="pick">Which trustee are you?</label>
        <select id="pick" data-do="pick">${TRUSTEES.map((x, i) => `<option value="${i}"${i === s.trustee ? " selected" : ""}>${x.name}</option>`).join("")}</select>
        <h2>Hello, ${t.name}</h2>
        <p>Maya asked you to keep this code safe. You can't read her wishes with it alone.</p>
        <div class="card">
          <div class="code-box">${t.code}</div>
          <p>This is Maya's Leave Word code. When the time comes, go to the Leave Word site with one other trusted person's code.</p>
          <p class="meta">When the time comes, give it to ${EXECUTOR} on the Unlock screen.</p>
        </div>
        ${giveControl(page, t)}`;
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
        <input id="c${i}" class="code" type="text" data-code="${i}" value="${esc(s.entered[i])}" placeholder="XXXX-XXXX" autocomplete="off">`).join("")}
      <p class="meta" id="count">${countLine(n)}</p>
      <div class="actions"><button class="btn" data-do="unlock"${n < 2 ? " disabled" : ""}>Open the wishes</button></div>
      <p class="meta">Codes are typed here by Sam only. The assistant never sees them.</p>
      <p class="meta">Demo hint: switch to a trustee to see their code, then come back as Sam.</p>`;
  },

  carry(s, page) {
    if (!s.unlocked) return `<h1>Carry out</h1>${notice("The wishes are still locked. Two trustee codes are needed first.", true)}`;
    const isSam = s.role === "executor";
    return `<h1>Carry out</h1>
      <p class="lead">One account at a time. Each site is contacted only with permission, and each change only after ${isSam ? "you confirm" : "Sam confirms"}.</p>
      ${isSam ? "" : notice("Only Sam, the executor, can approve these steps. You're seeing a read-only view.", true)}
      ${notice(isSam
        ? "Use the buttons below, or ask the assistant at the bottom of the page. Either way, you confirm every step yourself."
        : "Sam can use the buttons below or the assistant. Sam confirms every step either way.", true)}
      ${ACCOUNTS.map((a) => {
        const step = s.steps[a.id];
        const tag = step === "done" ? `<span class="tag done">Done</span>` : step === "allowed" ? `<span class="tag">Waiting for confirmation</span>` : `<span class="tag">Not started</span>`;
        let act = "";
        if (isSam && !step) act = `<button class="btn ghost" data-do="allow" data-id="${a.id}">Allow contact with ${a.name}</button>`;
        if (isSam && step === "allowed") act = `<p>Planned change: <strong>${esc(page.wishText(a))}</strong>.</p>
          <button class="btn accent" data-do="confirm" data-id="${a.id}">Confirm this change</button>`;
        return `<div class="card"><div class="row"><div><h3>${a.name}</h3><p class="meta">Maya's wish: ${esc(page.wishText(a))}</p></div>${tag}</div>${act}</div>`;
      }).join("")}
      ${ACCOUNTS.every((a) => s.steps[a.id] === "done") ? `<div class="actions"><a class="btn" href="#report">See the final report</a></div>` : ""}`;
  },

  report(s, page) {
    if (!s.unlocked) return `<h1>Final report</h1>${notice("There's no report yet. The wishes haven't been opened.", true)}`;
    const done = ACCOUNTS.filter((a) => s.steps[a.id] === "done").length;
    return `<h1>Final report</h1>
      <p class="lead">${done} of ${ACCOUNTS.length} of ${OWNER}'s wishes carried out by ${EXECUTOR}.</p>
      <table><tr><th>Account</th><th>Wish</th><th>Status</th></tr>
        ${ACCOUNTS.map((a) => `<tr><td>${a.name}</td><td>${esc(page.wishText(a))}</td><td>${s.steps[a.id] === "done" ? "Done" : "Not yet"}</td></tr>`).join("")}
      </table>
      <h2>Record</h2>
      <table><tr><th>When</th><th>What happened</th></tr>
        ${s.log.map((l) => `<tr><td class="meta">${esc(l.at)}</td><td>${esc(l.text)}</td></tr>`).join("")}
      </table>`;
  },
};

function render() {
  const page = App.page;
  if (!page) return; // still starting up
  const name = currentScreen();
  const draw = screens[name] || screens.home;
  view.innerHTML = draw(page.state, page);
  for (const a of document.getElementById("steps").querySelectorAll("a")) {
    a.classList.toggle("here", a.getAttribute("href") === "#" + name);
  }
  for (const b of document.getElementById("role-switch").querySelectorAll("button")) {
    b.setAttribute("aria-pressed", String(b.dataset.role === page.state.role));
  }
}

// ---------- The page's own buttons. They call the same methods as the assistant. ----------

document.getElementById("role-switch").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b) App.page.setRole(b.dataset.role);
});

view.addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset.wish) App.page.setWish(t.dataset.wish, Number(t.value));
  if (t.dataset.do === "pick") App.page.pickTrustee(Number(t.value));
});

view.addEventListener("input", (e) => {
  const t = e.target;
  if (t.dataset.code === undefined) return;
  const result = App.page.enterCode(Number(t.dataset.code), t.value);
  if (!result.ok) return;
  document.getElementById("count").textContent = countLine(result.accepted);
  view.querySelector('[data-do="unlock"]').disabled = result.accepted < 2;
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
    allow: () => page.requestContact(id),
    confirm: () => page.carryOut(id),
  }[b.dataset.do];
  if (run) run();
});

document.getElementById("reset").addEventListener("click", () => App.page.reset());

if (typeof window !== "undefined" && window.addEventListener) {
  window.addEventListener("hashchange", render);
}
render();
