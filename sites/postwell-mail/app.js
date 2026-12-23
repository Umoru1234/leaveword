// A fictional partner site's page. The page's buttons and its assistant's actions
// (site-actions.js) call the same methods on App.page. The rules are in records.js.
//
// Leave Word can also open this page with a request in the address, after
// "#leaveword=". The page then shows the request, checks it against the records, and
// lets the visitor confirm it here. That is how Sam carries out a wish without the AI.
import { CONFIG } from "./partner-config.js";
import { Records } from "./records.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export class PartnerPage {
  constructor() {
    this.records = new Records();
    this.result = null;     // the latest result shown in the request panel
  }

  getAccount() { return this.records.account(); }
  checkClaim(args) { return this.records.checkClaim(args); }
  checkWish(args) { return this.records.checkWish(args); }

  carryOut(args) {
    const done = this.records.carryOut(args);
    this.result = done;
    render();
    return done;
  }

  // The request Leave Word put in the address, if any.
  requestFromAddress() {
    const hash = globalThis.location?.hash || "";
    if (!hash.startsWith("#leaveword=")) return null;
    try {
      const r = JSON.parse(decodeURIComponent(hash.slice("#leaveword=".length)));
      return {
        caseNumber: String(r.caseNumber || ""),
        certificateRef: String(r.certificateRef || ""),
        accountRef: String(r.accountRef || ""),
        wish: String(r.wish || ""),
      };
    } catch {
      return null;
    }
  }
}

export class App {
  static page = new PartnerPage();
}

const view = document.getElementById("view");

function requestPanel(page) {
  const request = page.requestFromAddress();
  if (!request) return "";
  if (page.result?.ok) {
    return `<section class="card request" id="request-panel">
      <h2>Done</h2>
      <p class="ok">${esc(page.result.whatWasDone)}</p>
      <p>Reference for Leave Word: <strong class="ref" id="done-reference">${esc(page.result.reference)}</strong></p>
      <p class="meta">Copy this reference into Leave Word's Carry out screen. You can close this tab.</p>
    </section>`;
  }
  if (page.result && !page.result.ok) {
    return `<section class="card request" id="request-panel"><h2>Nothing was done</h2><p>${esc(page.result.reason)}</p></section>`;
  }
  const check = page.checkWish(request);
  const rows = [
    ["Leave Word case", request.caseNumber],
    ["Death certificate", request.certificateRef],
    ["Account", request.accountRef],
    ["Maya's wish", request.wish],
  ].map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("");
  return `<section class="card request" id="request-panel">
    <h2>Request from Leave Word</h2>
    <p>Maya Lindqvist's executor asks ${esc(CONFIG.name)} to carry out this wish.</p>
    <dl>${rows}</dl>
    ${check.ok
      ? `<p class="ok" id="will-happen">Checked against our records: the claim matches. If you confirm, ${esc(check.willDo)}</p>
         <div class="actions"><button class="btn" data-do="confirm">Confirm this change</button>
         <button class="btn ghost" data-do="decline">Don't do this</button></div>`
      : `<p class="bad">${esc(check.reason)}</p>`}
  </section>`;
}

// Draw the page from the saved records. Exported so tests can redraw it.
export function render() {
  const page = App.page;
  if (!page) return;
  page.records.reload();
  const a = page.getAccount();
  view.innerHTML = `
    ${requestPanel(page)}
    <h1>${esc(a.holder)}</h1>
    <p class="lead">${esc(a.account)}</p>
    <section class="card">
      <h2>Account record</h2>
      <dl>${Object.entries(a.details).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
    </section>
    <section class="card">
      <h2>Death notice on file</h2>
      <p>${esc(a.deathNoticeOnFile)}</p>
    </section>
    <section class="card" id="executor-requests">
      <h2>Executor requests</h2>
      ${a.executorRequests.length
        ? `<ul class="requests">${a.executorRequests.map((r) => `<li>
            <p><strong>${esc(r.wish)}</strong></p>
            <dl><dt>Reference</dt><dd class="ref">${esc(r.reference)}</dd>
            <dt>Leave Word case</dt><dd>${esc(r.caseNumber)}</dd>
            <dt>Status</dt><dd>${esc(r.status)}</dd>
            ${r.whatWasDone ? `<dt>What was done</dt><dd>${esc(r.whatWasDone)}</dd>` : ""}
            <dt>When</dt><dd>${esc(r.when)}</dd></dl></li>`).join("")}</ul>`
        : `<p>None carried out yet.</p>`}
      <p class="meta">Requests come from Leave Word, checked against the notice above, and are confirmed on this site.</p>
    </section>`;
}

view.addEventListener("click", (e) => {
  const b = e.target.closest("[data-do]");
  if (!b) return;
  const page = App.page;
  const request = page.requestFromAddress();
  if (!request) return;
  if (b.dataset.do === "confirm") page.carryOut(request);
  if (b.dataset.do === "decline") {
    page.result = { ok: false, reason: "You chose not to do this. Nothing changed." };
    render();
  }
});

// An old address may still end in "#leaveword-reset", from history, a bookmark or a
// restored tab: an earlier version of Leave Word used it. Remove that part from the
// address, without reloading, and do nothing else. This page never resets itself or
// sends the browser anywhere when it loads. Exported for the tests.
export function cleanAddress(where = globalThis.location, history = globalThis.history) {
  if (where?.hash !== "#leaveword-reset") return false;
  history?.replaceState?.(null, "", `${where.pathname || "/"}${where.search || ""}`);
  return true;
}

document.getElementById("reset").addEventListener("click", () => {
  App.page.records.reset();
  App.page.result = null;
  render();
});

if (typeof window !== "undefined" && window.addEventListener) {
  window.addEventListener("hashchange", () => { App.page.result = null; render(); });
  // A confirm in this site's own window, or in another tab, saves to this site's storage.
  window.addEventListener("storage", () => render());
}
cleanAddress();
render();
