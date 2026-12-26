// Leave Word partner kit: the site's own confirm window for carry_out_wish.
//
// Generalised from the three example account sites' bridge/wish-window.js. It runs in a
// window on the site's own origin, opened by the runtime when the executor allows the
// action (confirmsInWindow). It checks the request against the site's records first: a
// request the site refuses opens no window and gets only the reason. Otherwise it shows
// what will happen and waits for the visitor's own Confirm. Nothing changes before that.
// The executor's agent gets back only the reply: the reference and what was done.
//
//   import { confirmInWindow } from "./kit/confirm-window.js";
//   const confirmAndCarryOut = confirmInWindow({
//     siteName: "Fernhill Bank",
//     checkWish: (request) => myRecords.checkWish(request), // read only; {ok, willDo, account} or {ok: false, reason}
//     carryOut: (request) => myRecords.carryOut(request),   // the change; {ok, reference, ...}
//   });

export const CONFIRM_LABEL = "Confirm this change";
export const DECLINE_LABEL = "Don't do this";

const sentence = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);

function element(doc, tag, text, className = "") {
  const el = doc.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}

function hostOf(origin) {
  try {
    return new URL(origin).host;
  } catch {
    return "another site";
  }
}

/**
 * Make carry_out_wish's handler for a site.
 *
 * :param options: {siteName, checkWish, carryOut, doc?}. checkWish must change nothing.
 * :return: (request, context) => Promise<reply>, for the kit's confirmAndCarryOut.
 */
export function confirmInWindow({ siteName, checkWish, carryOut, doc = globalThis.document }) {
  if (typeof checkWish !== "function" || typeof carryOut !== "function") throw new Error("confirmInWindow needs checkWish and carryOut.");
  return async (request, context) => {
    const check = await checkWish(request);
    if (!check?.ok) return check; // refused: no window, only the reason
    const caller = hostOf(context?.callerOrigin);
    return new Promise((resolve) => show(doc, { siteName, request, check, caller, carryOut, resolve }));
  };
}

function show(doc, state) {
  doc.title = `${state.siteName}: confirm a Leave Word request`;
  const box = element(doc, "main", "", "window");
  const card = element(doc, "section", "", "card request");
  card.append(
    element(doc, "h1", "Confirm a Leave Word request"),
    element(doc, "p", `The Leave Word assistant on ${state.caller} asks ${state.siteName} to carry out a wish for this account. We checked it against our records. Nothing happens until you confirm here.`),
  );
  const list = doc.createElement("dl");
  const rows = [
    ["Leave Word case", state.check.caseNumber ?? state.request.caseNumber],
    ["Death certificate", state.check.certificateRef ?? state.request.certificateRef],
    ["Account", state.check.account ?? state.request.accountRef],
    ["Wish", state.check.wish ?? state.request.wish],
    ...(state.check.willDo ? [["If you confirm", sentence(state.check.willDo)]] : []),
  ];
  for (const [label, value] of rows) list.append(element(doc, "dt", label), element(doc, "dd", String(value)));
  const confirm = element(doc, "button", CONFIRM_LABEL, "btn");
  confirm.type = "button";
  const decline = element(doc, "button", DECLINE_LABEL, "btn ghost");
  decline.type = "button";
  const actions = element(doc, "div", "", "actions");
  actions.append(confirm, decline);
  card.append(list, actions);
  box.append(card);
  let answered = false;
  const finish = (title, lines, reply) => {
    const panel = element(doc, "section", "", "card request");
    panel.append(element(doc, "h2", title), ...lines.map((l) => element(doc, "p", l)));
    box.replaceChildren(panel);
    state.resolve(reply);
  };
  confirm.addEventListener("click", async () => {
    if (answered) return;
    answered = true;
    const done = await state.carryOut(state.request);
    if (!done?.ok) {
      finish("Nothing was done", [done?.reason || "The change could not be made."], { ok: false, reason: done?.reason || "The change could not be made." });
      return;
    }
    finish("Done", [done.whatWasDone || "", `Reference: ${done.reference}`, `This window closes now. The chat on ${state.caller} gets the reference too.`], {
      ...done,
      ok: true,
      note: "Done. The visitor confirmed it in this site's window, which has now closed.",
    });
  });
  decline.addEventListener("click", () => {
    if (answered) return;
    answered = true;
    finish("Nothing was done", [`This window closes now, and the chat on ${state.caller} carries on.`], {
      ok: false,
      reason: `The visitor chose not to do this in ${state.siteName}'s window. Nothing changed.`,
    });
  });
  doc.body.append(box);
  // Focus the heading, not Confirm, so a stray Enter confirms nothing.
  const title = card.children[0];
  title.tabIndex = -1;
  title.focus?.();
}
