// The one change this site lets Leave Word ask for: carry out one of Maya's wishes.
// Based on the agentify-website skill's templates/bridge/write-window.js.
//
// It runs in a window on this site, not in Leave Word's page. The window checks the
// request against this site's records, shows what will happen, and waits for the
// visitor's own Confirm. Leave Word's chat gets back only the reference and what was done.
// It asks for no personal details: everything it needs is in the request.
import { CONFIG } from "../partner-config.js";
import { Records } from "../records.js";

const sentence = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export class WishWindow {
  static CONFIRM_LABEL = "Confirm this change";
  static DECLINE_LABEL = "Don't do this";

  // What the agent is told about carry_out_wish. The action itself is defined by the Leave
  // Word partner kit (kit/partner-kit.js), in bridge/bridge-actions.js.
  static DESCRIPTION() {
    return `Carry out Maya's wish for this account at ${CONFIG.name}, only after website_check_death_claim matched in this turn, with the same values and the wish copied exactly. A window opens on this site, where the visitor checks it and confirms; do not ask in chat. It returns once they confirm or decline there: with ok true it is done, with the reference and what was done; otherwise ok false with the reason.`;
  }

  // Check the request first. A request the site refuses gets no window, only the reason.
  static start(args, context) {
    const records = new Records();
    const check = records.checkWish(args);
    if (!check.ok) return check;
    const state = { records, request: args, check, caller: WishWindow.hostOf(context?.callerOrigin), done: false };
    return new Promise(WishWindow.show.bind(null, state));
  }

  static show(state, resolve) {
    state.resolve = resolve;
    document.title = `${CONFIG.name}: confirm a Leave Word request`;
    const styled = WishWindow.addStyles();
    const header = document.createElement("header");
    header.className = "top";
    header.append(WishWindow.element("span", CONFIG.name, "brand"));
    const box = WishWindow.element("main", "", "window");
    const intro = WishWindow.element("section", "", "card request");
    intro.append(
      WishWindow.element("h1", "Confirm a Leave Word request"),
      WishWindow.element("p", `The Leave Word assistant on ${state.caller} asks ${CONFIG.name} to carry out ${CONFIG.holder}'s wish. We checked it against our records. Nothing happens until you confirm here.`),
    );
    const list = document.createElement("dl");
    for (const [label, value] of [
      ["Leave Word case", state.check.caseNumber],
      ["Death certificate", state.check.certificateRef],
      ["Account", state.check.account],
      ["Maya's wish", state.check.wish],
      ["If you confirm", sentence(state.check.willDo)],
    ]) {
      list.append(WishWindow.element("dt", label), WishWindow.element("dd", value));
    }
    const confirmButton = WishWindow.element("button", WishWindow.CONFIRM_LABEL, "btn");
    confirmButton.type = "button";
    const declineButton = WishWindow.element("button", WishWindow.DECLINE_LABEL, "btn ghost");
    declineButton.type = "button";
    const actions = WishWindow.element("div", "", "actions");
    actions.append(confirmButton, declineButton);
    intro.append(list, actions);
    box.append(intro);
    confirmButton.addEventListener("click", WishWindow.confirm.bind(null, state, box));
    declineButton.addEventListener("click", WishWindow.decline.bind(null, state, box));
    state.confirmButton = confirmButton;
    state.declineButton = declineButton;
    document.body.append(header, box);
    // Focus the heading, not Confirm, so a stray Enter confirms nothing.
    const title = intro.children[0];
    title.tabIndex = -1;
    title.focus?.();
    // Stay blank until the stylesheet is in, so the window never shows undesigned.
    const root = document.documentElement;
    if (styled && root?.style) {
      root.style.visibility = "hidden";
      styled.then(() => {
        root.style.visibility = "";
        title.focus?.(); // a hidden heading cannot take focus
      });
    }
  }

  static confirm(state, box) {
    if (state.done) return;
    state.done = true;
    const done = state.records.carryOut(state.request);
    const panel = WishWindow.element("section", "", "card request");
    if (!done.ok) {
      panel.append(WishWindow.element("h2", "Nothing was done"), WishWindow.element("p", done.reason));
      box.replaceChildren(panel);
      state.resolve(done);
      return;
    }
    panel.append(
      WishWindow.element("h2", "Done"),
      WishWindow.element("p", done.whatWasDone),
      WishWindow.element("p", `Reference: ${done.reference}`),
      WishWindow.element("p", `This window closes now. The chat on ${state.caller} gets the reference too.`),
    );
    box.replaceChildren(panel);
    state.resolve({
      ok: true,
      site: done.site,
      reference: done.reference,
      account: done.account,
      wish: done.wish,
      whatWasDone: done.whatWasDone,
      note: "Done. The visitor confirmed it in this site's window, which has now closed.",
    });
  }

  static decline(state, box) {
    if (state.done) return;
    state.done = true;
    const panel = WishWindow.element("section", "", "card request");
    panel.append(
      WishWindow.element("h2", "Nothing was done"),
      WishWindow.element("p", `This window closes now, and the chat on ${state.caller} carries on.`),
    );
    box.replaceChildren(panel);
    state.resolve({ ok: false, reason: `The visitor chose not to do this in ${CONFIG.name}'s window. Nothing changed.` });
  }

  static addStyles() {
    if (!document.head) return null;
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = new URL("../styles.css", import.meta.url).href;
    // Ready when the stylesheet loads or fails, or after 1.5 seconds: a slow or missing
    // file must never keep the visitor from seeing what they are asked to confirm.
    const ready = new Promise((resolve) => {
      sheet.addEventListener("load", resolve);
      sheet.addEventListener("error", resolve);
      setTimeout(resolve, 1500);
    });
    document.head.append(sheet);
    return ready;
  }

  static hostOf(origin) {
    try {
      return new URL(origin).host;
    } catch {
      return "another site";
    }
  }

  static element(tag, text, className = "") {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    return element;
  }
}
