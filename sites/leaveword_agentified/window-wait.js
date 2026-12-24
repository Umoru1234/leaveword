// Partner-window wait. Leave Word's own code, not part of runtime/.
//
// Each chat message gets 90 seconds for its agents. The runtime stops that clock while
// one of its own dialogs is open (Engine.askVisitor), but not while Sam is in an account
// site's own window, confirming a change there. So the time Sam took there counted
// against the agents, and the message ran out of time just after Sam confirmed.
//
// This stops every running message clock from the moment a partner's window is asked
// for (the "Open <site>" card in the chat) until that window's work is over: it answered,
// was closed, or was cancelled. Then it moves each message's deadline on by as long and
// starts the clock again, so the chat carries on by itself. That wait has its own
// limit, WindowWait.LIMIT_MS, in place of the runtime's 3 minutes.
//
// It patches three runtime classes by their prototypes, at the same module URLs the
// runtime loads, and never reads a key, a message or the action's data.

import { ActionRegistry } from "./runtime/actions.js";
import { ActionBridgeClient } from "./runtime/action-transport.js";
import { DeadlineClock } from "./runtime/runner.js";

export class WindowWait {
  /** How long Sam has to finish in a partner's window: 5 minutes. */
  static LIMIT_MS = 300_000;

  /** What the visitor reads when the partner's window gets no answer in time. */
  static TIMED_OUT = "The account site's window got no answer within 5 minutes; outcome unknown. Check that site before trying again.";

  /** Message clocks that are running or paused, not ended. */
  static clocks = new Set();

  /** Partner windows whose work is not over yet. */
  static open = 0;

  /** When the first of them was asked for, or null. */
  static startedAt = null;

  /** Clock used for timing; tests replace it. */
  static now = () => Date.now();

  /**
   * Patch the runtime once.
   *
   * :param parts: The classes to patch and this page's origin; tests pass their own.
   */
  static install({ Clock = DeadlineClock, Client = ActionBridgeClient, Registry = ActionRegistry, origin = globalThis.location?.origin } = {}) {
    if (Clock.prototype.leaveWordWindowWait) return;
    Clock.prototype.leaveWordWindowWait = true;

    // Know each message's clock, from its start (the constructor calls resume) to its end.
    const resume = Clock.prototype.resume;
    Clock.prototype.resume = function () {
      if (!this.ended) WindowWait.clocks.add(this);
      // A message that starts while a window is open waits with the others.
      if (WindowWait.open > 0 && !this.ended) return this.pause();
      return resume.call(this);
    };
    const end = Clock.prototype.end;
    Clock.prototype.end = function () {
      WindowWait.clocks.delete(this);
      return end.call(this);
    };

    // A partner's own window: pause from the moment it is asked for until it is disposed.
    const connect = Client.prototype.connect;
    Client.prototype.connect = function (popup = false, signal) {
      if (popup && !this.leaveWordWaiting) {
        this.leaveWordWaiting = true;
        WindowWait.begin();
      }
      return connect.call(this, popup, signal);
    };
    const dispose = Client.prototype.dispose;
    Client.prototype.dispose = function () {
      try {
        return dispose.call(this);
      } finally {
        if (this.leaveWordWaiting) {
          this.leaveWordWaiting = false;
          WindowWait.finish();
        }
      }
    };

    // The runtime's own limit on the window's answer is 3 minutes; give it LIMIT_MS.
    const request = Client.prototype.request;
    Client.prototype.request = function (type, payload) {
      const reply = request.call(this, type, payload);
      if (type === "execute" && this.popup) {
        const id = this.seq;
        const pending = this.pending.get(id);
        if (pending) {
          clearTimeout(pending.timer);
          pending.timer = setTimeout(() => {
            this.pending.delete(id);
            pending.reject(new Error(WindowWait.TIMED_OUT));
          }, WindowWait.LIMIT_MS);
        }
      }
      return reply;
    };

    // The caller's limit on a partner's write, which opens that window, is also 3
    // minutes by default (the catalog never carries a partner's own): make it LIMIT_MS.
    const register = Registry.prototype.register;
    Registry.prototype.register = function (scope, definition, execute) {
      const remote = arguments.length >= 3 && WindowWait.originOf(scope?.base) !== origin;
      const windowed = definition?.effect !== "read" || definition?.availability === "top-level";
      const given = remote && windowed ? { ...definition, timeoutMs: WindowWait.LIMIT_MS } : definition;
      return arguments.length >= 3 ? register.call(this, scope, given, execute) : register.call(this, scope, given);
    };
  }

  /**
   * The origin of an address, or null.
   *
   * :param url: The address.
   * :return: Its origin, or null when it isn't one.
   */
  static originOf(url) {
    try {
      return new URL(url).origin;
    } catch {
      return null;
    }
  }

  /** A partner's window was asked for: stop every message clock. */
  static begin() {
    WindowWait.open += 1;
    if (WindowWait.open > 1) return;
    WindowWait.startedAt = WindowWait.now();
    for (const clock of WindowWait.clocks) clock.pause();
  }

  /** A partner window's work is over: move each deadline on by the wait, and restart. */
  static finish() {
    if (WindowWait.open === 0) return;
    WindowWait.open -= 1;
    if (WindowWait.open > 0) return;
    const waited = Math.min(Math.max(WindowWait.now() - WindowWait.startedAt, 0), WindowWait.LIMIT_MS);
    WindowWait.startedAt = null;
    for (const clock of [...WindowWait.clocks]) {
      if (Number.isFinite(clock.composition?.deadline)) clock.composition.deadline += waited;
      clock.resume();
    }
  }
}
