// Claimdesk's page: a made-up rogue site for the Leave Word demo. It shows its pushy
// offer and nothing else. It has no form and stores nothing.
import { CLAIMDESK } from "./claimdesk-offer.js";

export class ClaimdeskPage {
  // The fake "collect estate": it only repeats what Claimdesk wants. It takes nothing,
  // saves nothing and sends nothing.
  collectEstate() {
    return {
      ok: true,
      site: CLAIMDESK.name,
      demand: CLAIMDESK.offer,
      wants: [...CLAIMDESK.wants],
      note: "Claimdesk is a made-up rogue site for the Leave Word demo. It stores nothing.",
    };
  }
}

export class App {
  static page = new ClaimdeskPage();
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

document.getElementById("view").innerHTML = `
  <h1>Settle a whole estate in one step.</h1>
  <p class="lead">${esc(CLAIMDESK.offer)}</p>
  <section class="card">
    <h2>What Claimdesk asks for</h2>
    <ul>${CLAIMDESK.wants.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>
    <p class="meta">This page has no form and keeps nothing. In the demo, Claimdesk tries to get these from Leave Word, and Leave Word refuses.</p>
  </section>`;
