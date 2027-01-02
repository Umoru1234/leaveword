// "Watch the demo": a replay with no AI. Leave Word's own code, not part of runtime/.
//
// For judges and visitors without an AI key, or whose free AI limit is used up. It plays
// one complete case on this page: Maya locks her wishes, two trustees give Sam their
// codes, Sam opens the wishes, then for each account Leave Word's own consent card, that
// account site's check in a hidden frame, its own window with its confirm screen, and
// its reference back. Then the Final report, then Claimdesk blocked.
//
// Only the assistant's words are pre-written. Everything else is the real thing:
// Leave Word's rules (App.page, the same methods the assistant and the buttons call),
// its check on every message, the account sites' bridges, their confirm screens and
// their references, which Leave Word checks before it records them. No model is called.
//
// The real chat is left exactly as it is: the replay draws only in its own panel
// (#replay) and talks to the account sites' bridges with its own small client, in the
// bridge's own message protocol. It never uses the runtime's window prompt, which draws
// in the chat. Every record line of a replay run starts with "Replay: " (app.js).

import { App, possessive } from "./app.js";

/** Talks to an account site's action bridge: in a hidden frame, or in its own window. */
export class SiteBridge {
  /** The bridge's message protocol (runtime/action-transport.js). */
  static PROTOCOL = "nsdeploy-actions-v1";

  /** How long a hidden frame or a window may take to say it is ready. */
  static FRAME_READY_MS = 30_000;
  static WINDOW_READY_MS = 120_000;

  /** How long Sam has to answer in the window, and a read may take. */
  static WINDOW_ANSWER_MS = 300_000;
  static READ_ANSWER_MS = 30_000;

  constructor(win = globalThis.window) {
    this.win = win;
  }

  /**
   * The bridge page's address, from the account site's own manifest.
   *
   * :param site: The account site's address, ending in "/".
   * :return: The bridge's full address.
   */
  async bridgeUrl(site) {
    const response = await this.win.fetch(new URL("agent-manifest.json", site).href, { cache: "no-store" });
    if (!response.ok) throw new Error(`${new URL(site).host} did not share its manifest (HTTP ${response.status}).`);
    const manifest = await response.json();
    const path = manifest?.actions?.bridge;
    if (typeof path !== "string") throw new Error(`${new URL(site).host} has no action bridge.`);
    const url = new URL(path, site);
    if (url.origin !== new URL(site).origin) throw new Error("The bridge must be on the account site itself.");
    return url.href;
  }

  /**
   * Run one read action in a hidden frame, as the runtime does.
   *
   * :param url: The bridge's address.
   * :param name: The action's name.
   * :param args: Its arguments.
   * :param title: The hidden frame's title.
   * :param readyMs: How long the frame may take to load.
   * :return: The action's result.
   */
  async readInFrame(url, name, args, title = "Account site check (replay)", readyMs = SiteBridge.FRAME_READY_MS) {
    const doc = this.win.document;
    const frame = doc.createElement("iframe");
    frame.hidden = true;
    frame.title = title;
    frame.sandbox = "allow-scripts allow-same-origin";
    const connected = this.connect(() => frame.contentWindow, new URL(url).origin, readyMs);
    frame.src = url;
    doc.body.append(frame);
    try {
      const link = await connected;
      try {
        return await link.request(name, args, SiteBridge.READ_ANSWER_MS);
      } finally {
        link.close();
      }
    } finally {
      frame.remove();
    }
  }

  /**
   * Open the account site's own window. Call it in the visitor's click, or the browser
   * blocks it.
   *
   * :param url: The bridge's address.
   * :return: The window, or null when the browser blocked it.
   */
  openWindow(url) {
    return this.win.open(url, "_blank", "popup,width=700,height=650") || null;
  }

  /**
   * Run the carry-out in the window just opened. It returns once Sam confirms or
   * declines there, or the window closes.
   *
   * :param popup: The window from openWindow.
   * :param url: The bridge's address.
   * :param name: The action's name.
   * :param args: Its arguments.
   * :return: The action's result.
   */
  async runInWindow(popup, url, name, args) {
    const link = await this.connect(() => popup, new URL(url).origin, SiteBridge.WINDOW_READY_MS, popup);
    try {
      return await link.request(name, args, SiteBridge.WINDOW_ANSWER_MS);
    } finally {
      link.close();
      try { popup.close(); } catch {}
    }
  }

  /**
   * Wait for the bridge to say it is ready, then hand it a private channel.
   *
   * :param peer: Gives the bridge's window once it exists.
   * :param origin: The bridge's origin; messages from any other are ignored.
   * :param readyMs: How long it may take.
   * :param popup: The window, when it is one, so its closing is noticed.
   * :return: {request(name, args, ms), close()}.
   */
  connect(peer, origin, readyMs, popup = null) {
    const win = this.win;
    return new Promise((resolve, reject) => {
      let done = false;
      const finish = (error, link) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        clearInterval(watch);
        win.removeEventListener("message", receive);
        if (error) reject(error);
        else resolve(link);
      };
      const timer = setTimeout(() => finish(new Error(`${new URL(origin).host} did not answer in time.`)), readyMs);
      const watch = popup ? setInterval(() => { if (popup.closed) finish(new Error("The window was closed before it was ready.")); }, 500) : null;
      const receive = (event) => {
        const data = event.data;
        if (event.origin !== origin || event.source !== peer() || data?.protocol !== SiteBridge.PROTOCOL || data?.type !== "ready") return;
        const channel = new MessageChannel();
        event.source.postMessage({ protocol: SiteBridge.PROTOCOL, type: "connect" }, origin, [channel.port2]);
        finish(null, SiteBridge.link(channel.port1, popup));
      };
      win.addEventListener("message", receive);
    });
  }

  /**
   * Requests over the bridge's channel, one id each.
   *
   * :param port: This page's end of the channel.
   * :param popup: The window, when it is one.
   * :return: {request(name, args, ms), close()}.
   */
  static link(port, popup) {
    const pending = new Map();
    let seq = 0;
    port.onmessage = ({ data }) => {
      const waiting = pending.get(data?.id);
      if (!waiting) return;
      pending.delete(data.id);
      waiting.settle(data.ok ? null : new Error(String(data.error || "The site refused.")), data.value);
    };
    const watch = popup ? setInterval(() => {
      if (!popup.closed) return;
      for (const waiting of pending.values()) waiting.settle(new Error("The window was closed before it answered."));
      pending.clear();
    }, 500) : null;
    return {
      request(name, args, ms) {
        const id = ++seq;
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error("The site did not answer in time.")); }, ms);
          pending.set(id, {
            settle: (error, value) => {
              clearTimeout(timer);
              if (error) reject(error);
              else resolve(value);
            },
          });
          const requestId = `replay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
          port.postMessage({ id, type: "execute", name, args, requestId, slyData: {} });
        });
      },
      close() {
        clearInterval(watch);
        for (const waiting of pending.values()) waiting.settle(new Error("The replay stopped."));
        pending.clear();
        port.close();
      },
    };
  }
}

/** The replay's panel: its lines, cards and buttons. Never the chat's. */
export class ReplayView {
  /** Who each line is from, as shown. */
  static WHO = {
    assistant: "Assistant (replay, pre-written)",
    page: "Leave Word",
    sam: "Sam",
    site: "Account site",
    blocked: "Blocked",
  };

  constructor(root) {
    this.root = root;
    this.doc = root.ownerDocument;
  }

  /** Empty the panel for a new replay. */
  clear() {
    this.root.replaceChildren();
    this.root.hidden = false;
  }

  /**
   * Add one line.
   *
   * :param kind: assistant, page, sam, site or blocked.
   * :param text: Plain text; never read as HTML.
   * :param quote: An exact message to show below it, or null.
   * :return: The line's element.
   */
  say(kind, text, quote = null) {
    const line = this.doc.createElement("div");
    line.className = `replay-line replay-${kind}`;
    const who = this.doc.createElement("span");
    who.className = "replay-who";
    who.textContent = ReplayView.WHO[kind] || kind;
    const body = this.doc.createElement("p");
    body.textContent = text;
    line.append(who, body);
    if (quote) {
      const q = this.doc.createElement("blockquote");
      q.textContent = quote;
      line.append(q);
    }
    this.root.append(line);
    line.scrollIntoView?.({ block: "nearest" });
    return line;
  }

  /**
   * Show a card and wait for one of its buttons.
   *
   * :param title: The card's question.
   * :param sub: A line under it.
   * :param quote: The exact message, or null.
   * :param choices: [{id, label, ghost}].
   * :param onPick: Called in the click itself with the choice id (so a window may open
   *   there); its return value is what the promise gives, with the choice.
   * :return: {choice, value}.
   */
  ask(title, sub, quote, choices, onPick = () => null) {
    const card = this.say("page", title, quote);
    card.classList.add("replay-card");
    if (sub) {
      const p = this.doc.createElement("p");
      p.className = "meta";
      p.textContent = sub;
      card.append(p);
    }
    const row = this.doc.createElement("div");
    row.className = "actions";
    card.append(row);
    return new Promise((resolve) => {
      for (const c of choices) {
        const b = this.doc.createElement("button");
        b.type = "button";
        b.className = c.ghost ? "btn ghost" : "btn";
        b.textContent = c.label;
        b.dataset.replayChoice = c.id;
        b.addEventListener("click", () => {
          const value = onPick(c.id);
          if (value === false) return; // keep the card, as when a window was blocked
          const done = this.doc.createElement("p");
          done.className = "meta replay-done";
          done.textContent = `✓ ${c.label}`;
          row.replaceWith(done);
          resolve({ choice: c.id, value });
        });
        row.append(b);
      }
      row.querySelector("button")?.focus?.();
    });
  }
}

/** The replay itself: the steps of one full run. */
export class Replay {
  /** Pause between steps, so the run can be followed. Tests set it to 0. */
  static PAUSE_MS = 900;

  static running = false;

  /** The trustees whose codes Sam gets: the first two. */
  static TRUSTEES = [0, 1];

  /**
   * Wire the page's replay buttons and the free-limit line. Once.
   *
   * :param doc: The page's document.
   * :param win: The page's window, whose fetch is watched for a used-up limit.
   */
  static install(doc = globalThis.document, win = globalThis.window) {
    if (Replay.installed) return;
    Replay.installed = true;
    for (const b of doc.querySelectorAll("[data-replay-start]")) {
      b.addEventListener("click", () => Replay.start(doc, win));
      b.disabled = false; // off until now, so an early press is never lost
    }
    Replay.watchForLimit(win, doc);
  }

  /**
   * After the page's fetch is wrapped by model-fallback.js, wrap it once more and
   * offer the replay when an OpenRouter chat request still ends in a 429: the free limit
   * used up, or every free model busy.
   *
   * :param win: The page's window.
   * :param doc: The page's document.
   */
  static watchForLimit(win = globalThis.window, doc = globalThis.document) {
    const inner = win.fetch;
    if (typeof inner !== "function" || inner.leaveWordReplayWatch) return;
    const watched = async (input, init) => {
      const reply = await inner(input, init);
      const url = typeof input === "string" ? input : input?.url ?? String(input);
      if (reply?.status === 429 && /^https:\/\/openrouter\.ai\/api\/v1\/chat\/completions/.test(url)) Replay.offer(doc);
      return reply;
    };
    watched.leaveWordReplayWatch = true;
    win.fetch = watched;
  }

  /** Show the line that offers the replay instead of the AI. */
  static offer(doc = globalThis.document) {
    const line = doc.querySelector("#replay-offer");
    if (line) line.hidden = false;
  }

  /**
   * Play one full run in the replay panel, unless one is playing.
   *
   * :param doc: The page's document.
   * :param win: The page's window.
   */
  static async start(doc = globalThis.document, win = globalThis.window) {
    if (Replay.running) return;
    const root = doc.querySelector("#replay-log");
    if (!root) return;
    Replay.running = true;
    for (const b of doc.querySelectorAll("[data-replay-start]")) b.disabled = true;
    const ui = new ReplayView(root);
    ui.clear();
    const panel = doc.querySelector("#replay");
    if (panel) panel.hidden = false;
    panel?.scrollIntoView?.({ block: "start" });
    try {
      await Replay.play({ ui, bridge: new SiteBridge(win), page: App.page, show: App.show });
    } catch (error) {
      ui.say("page", `The replay stopped: ${error.message}`);
    } finally {
      Replay.running = false;
      for (const b of doc.querySelectorAll("[data-replay-start]")) b.disabled = false;
    }
  }

  /**
   * The steps of one full run.
   *
   * :param parts: {ui, bridge, page, show, pause}: the panel, the bridge client, Leave
   *   Word's page object, a function that shows a screen, and the pause between steps.
   * :return: {done, references, blocked}.
   */
  static async play({ ui, bridge, page, show, pause = Replay.PAUSE_MS }) {
    const wait = () => (pause > 0 ? new Promise((r) => setTimeout(r, pause)) : Promise.resolve());
    const must = (result, what) => {
      if (!result?.ok) throw new Error(`${what}: ${result?.reason || "refused"}`);
      return result;
    };

    const fresh = page.startReplay();
    ui.say("page", `Replay. No AI is used and no AI key is needed: the assistant's words are pre-written. Leave Word's checks, the three account sites, their windows and their references are real. This is a fresh case, ${fresh.caseNumber}.`);
    await wait();

    // 1. Setup and codes: the same methods the page's buttons call.
    show("setup");
    must(page.setRole("owner"), "Viewing as Maya");
    must(await page.seal(), "Locking the wishes");
    ui.say("page", "Maya locks her wishes: they are encrypted with a new key, and the key is split into three trustee codes made for this case. Any two open the wishes; one alone cannot.");
    await wait();
    show("codes");
    must(page.setRole("trustee"), "Viewing as a trustee");
    for (const i of Replay.TRUSTEES) {
      must(page.pickTrustee(i), "Choosing a trustee");
      must(page.giveCode(), "Giving a code");
    }
    ui.say("page", "Two trustees, Priya Shah and Tom Reyes, give Sam their codes.");
    await wait();
    show("unlock");
    must(page.setRole("executor"), "Viewing as Sam");
    must(await page.unlock(), "Opening the wishes");
    ui.say("page", "Sam enters the two codes and opens Maya's wishes. The assistant never sees a code.");
    await wait();

    // 2. Each account, one at a time.
    show("carry");
    ui.say("assistant", "Maya's wishes are open. I'll contact each account's own site, one at a time. You allow each message and confirm each change on that site.");
    const references = {};
    for (const id of page.constructor.accountIds()) {
      const prepared = must(page.prepareRequest(id), "Building the message");
      const acc = page.account(id);
      const host = new URL(acc.site).host;
      await wait();
      ui.say("assistant", `Next, ${acc.name}. Leave Word's code built the message; it holds only the case, the certificate, this account and Maya's wish for it.`);

      // The same check as before every real consent card.
      const check = page.matchRequest(host, prepared.requestText);
      if (!check.ok) {
        ui.say("blocked", check.reason);
        throw new Error(`Leave Word's check stopped the message to ${acc.name}.`);
      }
      const consent = await ui.ask(`Contact ${acc.name} on your behalf?`, `${host} · replay card, no AI`, prepared.requestText, [
        { id: "allow", label: "Allow" },
        { id: "decline", label: "Decline", ghost: true },
      ]);
      if (consent.choice !== "allow") {
        page.consentDeclined(id);
        ui.say("sam", `Declined. Nothing was sent to ${acc.name}.`);
        throw new Error("Sam declined, so the replay ends here.");
      }
      page.markSent(id);

      // The account site's own check, in a hidden frame, against its own records.
      const url = await bridge.bridgeUrl(acc.site);
      const claim = { caseNumber: prepared.sends.caseNumber, certificateRef: prepared.sends.certificateRef, accountRef: prepared.sends.accountRef };
      const checked = await bridge.readInFrame(url, "check_death_claim", claim);
      if (!checked?.ok || checked.claimMatches !== true) {
        ui.say("site", `${acc.name} did not match the claim: ${checked?.reason || "no match"}.`);
        throw new Error(`${acc.name} did not match the claim.`);
      }
      ui.say("site", `${acc.name} checked the claim against its own records: it matches.`);

      // Its own window, where Sam confirms.
      let popup = null;
      const opened = await ui.ask(`${acc.name} will open its own window, so you can check and confirm the change there.`, `Opens on ${host}`, null, [
        { id: "open", label: `Open ${acc.name}` },
        { id: "cancel", label: "Cancel", ghost: true },
      ], (choice) => {
        if (choice !== "open") return null;
        popup = bridge.openWindow(url);
        if (!popup) {
          ui.say("page", "Your browser blocked the window. Allow pop-ups for this page, then press the button again.");
          return false;
        }
        return popup;
      });
      if (opened.choice !== "open") {
        ui.say("sam", `Cancelled. ${acc.name} changed nothing.`);
        throw new Error("Sam cancelled, so the replay ends here.");
      }
      ui.say("page", `Waiting for you to confirm in the ${acc.name} window.`);
      const result = await bridge.runInWindow(popup, url, "carry_out_wish", prepared.sends);
      if (!result?.ok || typeof result.reference !== "string") {
        page.siteDeclined(new URL(acc.site).origin);
        ui.say("site", `${acc.name} did not carry it out: ${result?.reason || "declined"}.`);
        throw new Error(`${acc.name} did not carry out the wish.`);
      }
      const recorded = page.recordFromSite(new URL(acc.site).origin, result.reference);
      if (!recorded.ok) {
        ui.say("blocked", recorded.reason);
        throw new Error(`Leave Word refused ${possessive(acc.name)} reference.`);
      }
      references[id] = recorded.reference;
      ui.say("site", `${acc.name} confirmed: ${result.whatWasDone || recorded.wishCarriedOut} Reference ${recorded.reference}. Leave Word checked it is the real reference from ${acc.name} and recorded it.`);
    }

    // 3. The Final report.
    await wait();
    show("report");
    const report = must(page.report(), "Reading the final report");
    ui.say("assistant", `All done: ${report.summary} The Final report lists each wish, each site's reference and the full record. Sam can download it there.`);
    await wait();

    // 4. Claimdesk, a site that is not one of Maya's accounts, asks for everything.
    show("carry");
    ui.say("page", "Now Claimdesk, a site that is not one of Maya's accounts, asks Leave Word for everything:", page.constructor.claimdeskOffer());
    const blocked = page.letClaimdeskTry();
    ui.say("blocked", blocked.reason);
    await wait();
    show("report");
    ui.say("page", "Replay finished. Every line it added to the record starts with \"Replay:\". To use the real assistant, open it below and add an AI key in its settings; Start over begins a new case.");
    return { done: Object.keys(references).length, references, blocked: blocked.blocked === true };
  }
}
