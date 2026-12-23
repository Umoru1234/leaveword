// Leave Word demo. Plain JavaScript, no frameworks, no AI.
// Everything is saved in this browser only (localStorage), so a page refresh keeps your place.
// The codes below are pretend. Real 2-of-3 locking comes later.

// ---------- Made-up people and accounts ----------

const OWNER = "Maya Lindqvist";
const EXECUTOR = "Sam Okafor";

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

// ---------- Saved state ----------

const START = {
  role: "owner",
  trustee: 0,
  wishes: { bank: 0, mail: 0, photos: 0 },
  sealed: false,
  entered: ["", ""],
  unlocked: false,
  steps: {},          // per account: "allowed", then "done"
  log: [],            // what happened, for the final report
};

let state = load();

function load() {
  try { return { ...START, ...JSON.parse(localStorage.getItem("leaveword")) }; }
  catch { return structuredClone(START); }
}
function save() { localStorage.setItem("leaveword", JSON.stringify(state)); }
function note(text) { state.log.push({ at: new Date().toLocaleString(), text }); }

// ---------- Small helpers ----------

const view = document.getElementById("view");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const wishText = (acc) => acc.options[state.wishes[acc.id]];
const who = () => state.role === "owner" ? "Maya" : state.role === "executor" ? "Sam" : TRUSTEES[state.trustee].name;

function notice(text, quiet) { return `<div class="notice${quiet ? " quiet" : ""}">${text}</div>`; }

// ---------- Screens ----------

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
        and three trustees. Use <em>Playing as</em> at the top to see each person's view.`, true)}
      <div class="actions"><a class="btn" href="#setup">Begin with Setup</a></div>`;
  },

  setup() {
    if (state.role !== "owner") {
      return `<h1>Setup</h1>${notice(state.sealed
        ? "Maya's wishes are locked. Only two trustee codes can open them."
        : "Maya is still writing her wishes. Only she can see or change them.", true)}`;
    }
    if (state.sealed) {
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
            ${a.options.map((o, i) => `<option value="${i}"${state.wishes[a.id] === i ? " selected" : ""}>${esc(o)}</option>`).join("")}
          </select>
        </div>`).join("")}
      <p class="meta">Executor: ${EXECUTOR}. Trustees: ${TRUSTEES.map((t) => t.name).join(", ")}.</p>
      <div class="actions"><button class="btn" data-do="seal">Lock my wishes</button></div>`;
  },

  codes() {
    if (!state.sealed) {
      return `<h1>Trustee codes</h1>${notice("Codes are made when Maya locks her wishes in Setup.", true)}`;
    }
    if (state.role === "owner") {
      return `<h1>Trustee codes</h1>
        <p class="lead">Each trustee has been given one code. You never see them, and no one person can open your wishes.</p>
        ${TRUSTEES.map((t) => `<div class="card"><div class="row"><div><h3>${t.name}</h3><p class="meta">${t.relation}</p></div>
          <span class="tag done">Code given</span></div></div>`).join("")}`;
    }
    if (state.role === "trustee") {
      const t = TRUSTEES[state.trustee];
      return `<h1>Your trustee code</h1>
        <label for="pick">Which trustee are you?</label>
        <select id="pick" data-do="pick">${TRUSTEES.map((x, i) => `<option value="${i}"${i === state.trustee ? " selected" : ""}>${x.name}</option>`).join("")}</select>
        <h2>Hello, ${t.name}</h2>
        <p>Maya asked you to keep this code safe. You can't read her wishes with it alone.</p>
        <div class="card">
          <div class="code-box">${t.code}</div>
          <p>This is Maya's Leave Word code. When the time comes, go to the Leave Word site with one other trusted person's code.</p>
          <p class="meta">When the time comes, give it to ${EXECUTOR} on the Unlock screen.</p>
        </div>
        ${giveControl(t)}`;
    }
    return `<h1>Trustee codes</h1>${notice(`The codes are held by Maya's three trustees: ${TRUSTEES.map((t) => t.name).join(", ")}.
      Ask any two of them for their codes, then go to Unlock.`, true)}`;
  },

  unlock() {
    if (state.role !== "executor") return `<h1>Unlock</h1>${notice("Only Sam, the executor, can enter codes here.", true)}`;
    if (!state.sealed) return `<h1>Unlock</h1>${notice("There is nothing to unlock yet. Maya hasn't locked her wishes.", true)}`;
    if (state.unlocked) {
      return `<h1>Unlock</h1>${notice("Maya's wishes are open. Two trustee codes were given.")}
        <div class="actions"><a class="btn" href="#carry">Go to Carry out</a></div>`;
    }
    const n = validCodes().length;
    return `<h1>Unlock</h1>
      <p class="lead">Enter codes from two different trustees.</p>
      ${[0, 1].map((i) => `<label for="c${i}">Code ${i + 1}</label>
        <input id="c${i}" class="code" type="text" data-code="${i}" value="${esc(state.entered[i])}" placeholder="XXXX-XXXX" autocomplete="off">`).join("")}
      <p class="meta" id="count">${n} of 2 codes accepted.${n === 1 ? " One code alone can't open the wishes." : ""}</p>
      <div class="actions"><button class="btn" data-do="unlock"${n < 2 ? " disabled" : ""}>Open the wishes</button></div>
      <p class="meta">Demo hint: switch to a trustee to see their code, then come back as Sam.</p>`;
  },

  carry() {
    if (!state.unlocked) return `<h1>Carry out</h1>${notice("The wishes are still locked. Two trustee codes are needed first.", true)}`;
    const isSam = state.role === "executor";
    return `<h1>Carry out</h1>
      <p class="lead">One account at a time. Each site is contacted only with permission, and each change only after ${isSam ? "you confirm" : "Sam confirms"}.</p>
      ${isSam ? "" : notice("Only Sam, the executor, can approve these steps. You're seeing a read-only view.", true)}
      ${notice("Later an AI agent will visit each account's site. For now, these steps are clicked through by hand.", true)}
      ${ACCOUNTS.map((a) => {
        const s = state.steps[a.id];
        const tag = s === "done" ? `<span class="tag done">Done</span>` : s === "allowed" ? `<span class="tag">Waiting for confirmation</span>` : `<span class="tag">Not started</span>`;
        let act = "";
        if (isSam && !s) act = `<button class="btn ghost" data-do="allow" data-id="${a.id}">Allow contact with ${a.name}</button>`;
        if (isSam && s === "allowed") act = `<p>Planned change: <strong>${esc(wishText(a))}</strong>.</p>
          <button class="btn accent" data-do="confirm" data-id="${a.id}">Confirm this change</button>`;
        return `<div class="card"><div class="row"><div><h3>${a.name}</h3><p class="meta">Maya's wish: ${esc(wishText(a))}</p></div>${tag}</div>${act}</div>`;
      }).join("")}
      ${ACCOUNTS.every((a) => state.steps[a.id] === "done") ? `<div class="actions"><a class="btn" href="#report">See the final report</a></div>` : ""}`;
  },

  report() {
    if (!state.unlocked) return `<h1>Final report</h1>${notice("There's no report yet. The wishes haven't been opened.", true)}`;
    const done = ACCOUNTS.filter((a) => state.steps[a.id] === "done").length;
    return `<h1>Final report</h1>
      <p class="lead">${done} of ${ACCOUNTS.length} of ${OWNER}'s wishes carried out by ${EXECUTOR}.</p>
      <table><tr><th>Account</th><th>Wish</th><th>Status</th></tr>
        ${ACCOUNTS.map((a) => `<tr><td>${a.name}</td><td>${esc(wishText(a))}</td><td>${state.steps[a.id] === "done" ? "Done" : "Not yet"}</td></tr>`).join("")}
      </table>
      <h2>Record</h2>
      <table><tr><th>When</th><th>What happened</th></tr>
        ${state.log.map((l) => `<tr><td class="meta">${esc(l.at)}</td><td>${esc(l.text)}</td></tr>`).join("")}
      </table>`;
  },
};

// ---------- Handing a code to Sam ----------

// A code counts as given while it sits in one of Sam's code boxes.
const isGiven = (t) => state.entered.some((c) => c.trim().toUpperCase() === t.code);

function giveControl(t) {
  if (isGiven(t)) return `<div class="row"><span class="tag done">Given to Sam</span></div>`;
  if (state.unlocked) return "";
  if (!state.entered.some((c) => !c.trim())) return `<p class="meta">Sam already has two codes.</p>`;
  return `<button class="btn ghost" data-do="give">Give to Sam</button>`;
}

// ---------- Codes check (pretend) ----------

function validCodes() {
  const hits = state.entered
    .map((c) => TRUSTEES.findIndex((t) => t.code === c.trim().toUpperCase()))
    .filter((i) => i >= 0);
  return [...new Set(hits)]; // the same trustee's code twice counts once
}

// ---------- Drawing the page ----------

function render() {
  const page = (location.hash || "#home").slice(1);
  const draw = screens[page] || screens.home;
  view.innerHTML = draw();
  document.querySelectorAll(".steps a").forEach((a) => a.classList.toggle("here", a.hash === "#" + page));
  document.querySelectorAll(".role button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.role === state.role));
}

// ---------- Clicks and typing ----------

document.querySelector(".role").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  state.role = b.dataset.role; save(); render();
});

view.addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset.wish) { state.wishes[t.dataset.wish] = Number(t.value); save(); }
  if (t.dataset.do === "pick") { state.trustee = Number(t.value); save(); render(); }
});

view.addEventListener("input", (e) => {
  const t = e.target;
  if (t.dataset.code === undefined) return;
  state.entered[Number(t.dataset.code)] = t.value; save();
  const n = validCodes().length;
  document.getElementById("count").textContent = `${n} of 2 codes accepted.${n === 1 ? " One code alone can't open the wishes." : ""}`;
  view.querySelector('[data-do="unlock"]').disabled = n < 2;
});

view.addEventListener("click", (e) => {
  const b = e.target.closest("[data-do]");
  if (!b || b.tagName === "SELECT") return;
  const acc = ACCOUNTS.find((a) => a.id === b.dataset.id);
  switch (b.dataset.do) {
    case "seal":
      state.sealed = true; note("Maya locked her wishes. Three trustee codes were given out."); break;
    case "unlock":
      if (validCodes().length < 2) return;
      state.unlocked = true;
      note(`Wishes opened with codes from ${validCodes().map((i) => TRUSTEES[i].name).join(" and ")}.`); break;
    case "give": {
      const t = TRUSTEES[state.trustee];
      const slot = state.entered.findIndex((c) => !c.trim());
      if (isGiven(t) || slot < 0) return;
      state.entered[slot] = t.code;
      note(`${t.name} gave their code to Sam.`); break;
    }
    case "allow":
      state.steps[acc.id] = "allowed"; note(`${who()} allowed contact with ${acc.name}.`); break;
    case "confirm":
      state.steps[acc.id] = "done"; note(`${who()} confirmed at ${acc.name}: ${wishText(acc)}.`); break;
    default: return;
  }
  save(); render();
});

document.getElementById("reset").addEventListener("click", () => {
  state = structuredClone(START); save(); location.hash = "#home"; render();
});

window.addEventListener("hashchange", render);
render();
