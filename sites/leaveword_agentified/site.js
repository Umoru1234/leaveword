// Mounts the assistant inside the existing page. Load it with:
//   <script type="module" src="site.js"></script>
// The page needs the mount markup from assistant-section.html.
// reviewDetails() below uses the page object's own read-only checks, imported by the
// same URL index.html loads app.js from.
import { App } from "./app.js";
// Retries a busy free OpenRouter model with the next one (Leave Word's own file).
import { ModelFallback } from "./model-fallback.js";

/**
 * Boots the browser runtime in the page's assistant section.
 *
 * It points the runtime at this folder, so the manifest, network and actions load from
 * the same place as the page. Before each irreversible action, it shows its own
 * confirmation dialog, written for the visitor.
 */
export class AssistantMount {
  /**
   * The first chat message once the visitor has a key: what the assistant can do here.
   */
  static GREETING = "Hello Sam. Once two trustee codes have opened Maya's wishes, I can send each account's own site the case details and Maya's wish for it, after you allow it on a card. You confirm each change on that site.";

  /**
   * The confirmation dialog's words for each irreversible action on this page. Leave
   * Word has none now: each change is confirmed on the account's own site, and each
   * message to that site needs Sam's Allow on the runtime's consent card.
   */
  static DIALOGS = {};

  /**
   * Boot the runtime and report the result in the status line.
   *
   * :return: The runtime engine, or null when boot failed.
   */
  static async start() {
    const status = document.querySelector("#assistant-status");
    try {
      return await AssistantMount.startAssistant(status);
    } finally {
      // "Start over" shows once the assistant has started, or said it could not. Before
      // then the conformance check, which waits for the chat, would take it for the
      // page's start button.
      const reset = document.querySelector("#reset");
      if (reset) {
        reset.hidden = false;
      }
    }
  }

  /**
   * The body of start(): boot the runtime and report the result in the status line.
   *
   * :param status: The status line element.
   * :return: The runtime engine, or null when boot failed.
   */
  static async startAssistant(status) {
    const siteBase = new URL("./", import.meta.url).href;
    try {
      // Before boot, so every model call goes through it.
      ModelFallback.install(window);
      // "Watch the demo" (Leave Word's own file): wire its buttons, and watch, outside
      // the fallback, for a free limit used up, to offer the replay then.
      const { Replay } = await import("./replay.js");
      Replay.install();
      // Before boot too: Sam's time in an account site's window doesn't count toward a
      // message's 90 seconds (Leave Word's own file).
      const { WindowWait } = await import("./window-wait.js");
      WindowWait.install();
      // A reference an account site's window hands back is recorded at once, even if an
      // assistant fails after that (Leave Word's own file).
      const { PartnerReceipts } = await import("./partner-receipts.js");
      PartnerReceipts.install(
        (origin, reference) => App.page.recordFromSite(origin, reference),
        undefined,
        (origin) => App.page.siteDeclined(origin),
      );
      // Next of Kin only reads, so it never needs a window (Leave Word's own file). It is
      // installed after boot but loaded here: the chat works as soon as boot is done, so
      // nothing may wait between boot and Leave Word's own consent check below.
      const { PeerAnswer } = await import("./peer-answer.js");
      // Label the chat for the conformance check as soon as the runtime draws it.
      AssistantMount.markChatForCheck();
      // Load the runtime here, so a missing or broken runtime is reported too.
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      PeerAnswer.install(booted.engine, () => App.page.papersAnswer);
      ModelFallback.trace = booted.trace;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? "Assistant needs your AI provider key. Add it in AI model settings below."
        : "Assistant connected to this page.";
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      status.textContent = "The assistant could not load. You can still use the page directly.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * Label the runtime's chat controls for the conformance check, which reads
   * data-agent-check marks first (starter/conformance/how_it_works.md). On Netlify's free
   * plan the page also carries Netlify's own badge, with a text box of its own, so the
   * marks make sure the check uses this site's chat. The runtime draws these controls,
   * and may draw them again, so the marks are added again whenever the chat changes.
   */
  static markChatForCheck() {
    const marks = [["#ns-key", "key"], ["#ns-apply", "key-save"], ["#ns-input", "input"], ["#ns-send", "send"]];
    const apply = () => {
      for (const [selector, mark] of marks) {
        const element = document.querySelector(selector);
        if (element && element.getAttribute("data-agent-check") !== mark) {
          element.setAttribute("data-agent-check", mark);
        }
      }
    };
    apply();
    const app = document.querySelector("#agent-app");
    if (app && typeof MutationObserver === "function") {
      new MutationObserver(apply).observe(app, {childList: true, subtree: true});
    }
  }

  /**
   * Tell whether the chat needs the visitor's key before it can answer. This is the same
   * test as the runtime's "API key required" badge in runtime/ui.js.
   *
   * :param engine: The runtime's engine.
   * :return: True when the site uses a real model, does not pay for it, and has no key.
   */
  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  /**
   * Replace the runtime's general first chat message with GREETING. "New chat" keeps the
   * first message, so the greeting stays for the whole visit.
   */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  /**
   * Ask the visitor to confirm actions before they run. One of this page's actions listed
   * in DIALOGS gets this page's dialog. Anything else, such as a partner site's action,
   * gets the runtime's own dialog.
   *
   * :param items: The actions waiting for confirmation, each with action, origin, effect
   *   and arguments.
   * :return: True when the visitor confirms.
   * :raises Error: The site's reason, when its own check refuses the action, or when a
   *   chat form bundles one of this page's DIALOGS actions with other actions.
   */
  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    // This page's dialog shows one action with its details and runs the site's own check.
    // A chat form that bundles such an action with others would skip both, so nothing
    // runs.
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    // A partner's action can have the same name as one of this page's. It gets the
    // runtime's dialog, which names the partner's origin, and this page's check never runs.
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        // A dialog would offer a button that cannot work. The runtime runs nothing
        // and gives the agent this reason as an "Error from tool" message.
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Ask the visitor, with the runtime's consent card, whether to contact a partner site.
   * Focus the card while it waits, then put focus back in the chat.
   *
   * :param info: What the card shows, such as the partner's label and host and the request.
   * :return: The card's answer, unchanged: "allow", "always" or "decline". The runtime
   *   declines the call when this returns anything else.
   */
  static async consent(info) {
    // Leave Word's own check comes first: only the exact message Leave Word's code built
    // for one account may go to that account's own site, and only the exact general
    // question it built may go to Next of Kin. Anything else is stopped here,
    // before the card, and nothing is sent. The thrown reason reaches the assistant as
    // "Error from tool ...".
    if (info?.kind !== "network") {
      const reason = "Leave Word blocked this: it only contacts the sites on its own list, and only with the message it built.";
      App.page.noteBlocked(reason);
      throw new Error(reason);
    }
    const check = App.page.matchRequest(info.peerOrigin, info.requestText);
    if (!check.ok) {
      // Shown in red on the page and kept in the Final report's record.
      App.page.noteBlocked(check.reason);
      throw new Error(check.reason);
    }
    // Then the runtime's own consent card, unchanged. It shows the partner's name, its
    // host and the message, which Leave Word keeps short enough to show in full.
    // defaultConsent() adds the card at once. The card has no role, and the stylesheet
    // hides the status line while it waits, so name the card and focus its title.
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    let decision = await answer;
    // Answering the card removes its buttons, so focus may fall to the page body.
    AssistantMount.keepFocusInChat();
    // "Always allow" would make the runtime skip the card, and this check, for that site
    // until the page is reloaded. Leave Word counts it as Allow for this one message.
    if (decision === "always") {
      decision = "allow";
    }
    // The case was started over, or locked, while this card was open: its Allow is void.
    if (check.papers && decision === "allow" && !App.page.matchRequest(info.peerOrigin, info.requestText).ok) {
      return "decline";
    }
    if (check.papers && decision === "allow") {
      App.page.papersAllowed(check.papers);
    } else if (check.papers) {
      App.page.papersConsent(false);
    } else if (decision === "allow") {
      App.page.markSent(check.accountId);
    } else {
      App.page.consentDeclined(check.accountId);
    }
    return decision;
  }

  /**
   * Name the newest consent card after its title, for screen readers. Move focus to that
   * title when focus is in the chat or on the page body, not from the page's own form.
   */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    // A visitor typing in the page's own form keeps focus, and their keystrokes.
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    // tabIndex -1 lets the title take focus. Enter cannot activate a title, so a stray
    // Enter answers nothing.
    title.tabIndex = -1;
    title.focus();
  }

  /**
   * Work out what the dialog says for one action: its words from DIALOGS, the readable
   * details and the exact call. This is plain data, so tests can check it.
   *
   * :param item: An action waiting for confirmation, with action, origin, effect and
   *   arguments.
   * :return: The title, sentence, button labels, details, exact call text and the
   *   site's refusal, if any.
   */
  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      // The dialog then opens the exact call, and the visitor decides.
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details: details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  /**
   * Give the readable details of one irreversible action, such as items, total, name,
   * email and what undoing it would cost, from the page's own read-only operations, so
   * no rule is copied here. When the operation's own check refuses the call, return
   * {refusal: reason}, and review() opens no dialog.
   *
   * :param action: The action name.
   * :param args: The action's arguments.
   * :return: Details by label, {refusal: reason}, or {} when the action has none.
   */
  static reviewDetails(action, args) {
    return {};
  }


  /**
   * Open the confirmation dialog: a question, a plain sentence, the readable details,
   * the exact call under "Technical details", and two buttons.
   *
   * :param content: What the dialog says, from dialogContent().
   * :param resolve: Receives true when the visitor confirms, and false otherwise.
   */
  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    // Start on the heading, which Enter cannot activate, so a stray Enter confirms nothing.
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      // Without readable details, open the exact call, so the visitor still sees it.
      exact.open = true;
    }
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    // Escape also closes the dialog, without "confirm".
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
    AssistantMount.placeNearChat(dialog);
  }

  /**
   * Put the open dialog over the chat's side of the screen, so Sam sees it and the chat
   * together without scrolling. First bring the chat into view. The dialog stays modal
   * and is always kept inside the window. Does nothing where there is no layout, as in
   * the Node tests, so the dialog then stays where the browser puts it: the middle.
   *
   * :param dialog: The dialog, already open.
   * :param view: The window, for its size.
   */
  static placeNearChat(dialog, view = globalThis.window) {
    const chat = document.getElementById("agent-app");
    if (!view || typeof chat?.getBoundingClientRect !== "function") {
      return;
    }
    chat.scrollIntoView?.({block: "nearest"});
    const area = chat.getBoundingClientRect();
    const gap = 16;
    const width = Math.min(420, view.innerWidth - 2 * gap);
    const height = dialog.offsetHeight || 360;
    // Over the right-hand part of the chat, inside the window.
    const left = Math.max(gap, Math.min(area.right - width - gap, view.innerWidth - width - gap));
    const top = Math.max(gap, Math.min(Math.max(area.top, 0) + gap, view.innerHeight - height - gap));
    dialog.className += " assistant-review-docked";
    dialog.style.width = `${width}px`;
    dialog.style.left = `${left}px`;
    dialog.style.top = `${top}px`;
  }

  /**
   * Remove the closed dialog and report the visitor's choice.
   *
   * :param dialog: The dialog that just closed.
   * :param resolve: Receives true when the visitor pressed the confirm button.
   */
  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  /**
   * Put focus back in the chat input when a dialog or the consent card left it on the
   * page body. A chat form disables its controls when it is sent, so focus can fall to
   * the body, and the next Tab would start at the top of the page.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

// Boot only in a browser. Node tests import this file to check the dialog's words.
if (typeof window !== "undefined") {
  await AssistantMount.start();
}
