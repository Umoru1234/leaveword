// Next of Kin in the chat. Leave Word's own code, not part of runtime/.
//
// The runtime gives another site's hidden frame 10 seconds to load. On a slow phone
// Next of Kin needs longer, and the runtime then opened it in a window instead. That
// window had nothing to show or confirm: it closed by itself a moment later, and the
// answer could still fail. This question only reads, so it never needs a window.
//
// For Next of Kin only, this file:
// - gives the hidden frame more time, and never opens a window;
// - does not count that loading time against the message's 90 seconds;
// - adds the site's own rule check, word for word, to what its assistant says. Leave Word
//   reads that check once Sam has allowed the question, and shows it on the page too. So
//   Sam gets the real answer even when that site's assistant is slow or makes a mistake.

import { answerText, PEER } from "./next-of-kin.js";
import { ActionBridgeClient } from "./runtime/action-transport.js";
import { WindowWait } from "./window-wait.js";

const PROTOCOL = "nsdeploy-actions-v1";
const ORIGIN = new URL(PEER.site).origin;
const isPeer = (url) => {
  try {
    return new URL(url).origin === ORIGIN;
  } catch {
    return false;
  }
};

export class PeerAnswer {
  /** How long the hidden frame may take to load. */
  static FRAME_MS = 45_000;

  /** How long to wait for that site's assistant once its rule check is in. */
  static AGENT_MS = 30_000;

  /**
   * Patch the runtime once.
   *
   * :param engine: The booted runtime engine.
   * :param own: Gives the promise of Leave Word's own read of the check, or null.
   * :param Client: The runtime's bridge client; tests pass their own.
   */
  static install(engine, own, Client = ActionBridgeClient) {
    if (!Client.prototype.leaveWordPeer) {
      Client.prototype.leaveWordPeer = true;
      const connect = Client.prototype.connect;
      Client.prototype.connect = function (popup = false, signal) {
        if (!isPeer(this.url)) return connect.call(this, popup, signal);
        if (popup) return Promise.reject(new Error(`${PEER.name} did not load in time.`));
        return PeerAnswer.connect(this, own, signal);
      };
    }
    const resolve = engine.resolveRemote.bind(engine);
    engine.resolveRemote = (ref, ...rest) => (isPeer(ref) ? PeerAnswer.session(() => resolve(ref, ...rest), own) : resolve(ref, ...rest));
  }

  /** Load the hidden frame, as the runtime does, but with more time. */
  static async connect(client, own, signal, doc = globalThis.document, win = globalThis.window) {
    if (client.port) return;
    WindowWait.begin();
    try {
      // Leave Word's own read loads the same files. Let it finish, and they are ready.
      await own();
      if (signal?.aborted) throw new Error("Action was cancelled.");
      await new Promise((resolve, reject) => {
        const frame = doc.createElement("iframe");
        frame.hidden = true;
        frame.title = `${PEER.name} check`;
        frame.sandbox = "allow-scripts allow-same-origin";
        const receive = (event) => {
          if (event.source !== frame.contentWindow || event.origin !== ORIGIN || event.data?.protocol !== PROTOCOL || event.data?.type !== "ready") return;
          const channel = new MessageChannel();
          client.port = channel.port1;
          client.port.onmessage = ({ data }) => {
            const waiting = client.pending.get(data?.id);
            if (!waiting) return;
            client.pending.delete(data.id);
            clearTimeout(waiting.timer);
            if (data.ok) waiting.resolve(data.value);
            else waiting.reject(new Error(data.error));
          };
          frame.contentWindow.postMessage({ protocol: PROTOCOL, type: "connect" }, ORIGIN, [channel.port2]);
          client.handshakeCleanup();
          client.rejectHandshake = null;
          resolve();
        };
        const timer = setTimeout(() => reject(new Error(`${PEER.name} did not load in time.`)), PeerAnswer.FRAME_MS);
        client.rejectHandshake = reject;
        client.handshakeCleanup = () => { clearTimeout(timer); win.removeEventListener("message", receive); };
        win.addEventListener("message", receive);
        client.frame = frame;
        frame.src = client.url;
        doc.body.append(frame);
      });
    } catch (error) {
      client.dispose();
      throw error;
    } finally {
      WindowWait.finish();
    }
  }

  /**
   * A session for the runtime: that site's assistant, with its rule check added.
   *
   * :param open: Loads the site's network and gives its session.
   * :param own: Gives the promise of the rule check, or null.
   * :return: {invoke(request, options)}, as the runtime expects.
   */
  static async session(open, own) {
    let site = null;
    let problem = null;
    let checked = null;
    WindowWait.begin();
    try {
      const check = Promise.resolve(own()).catch(() => null);
      site = await open().catch((error) => { problem = error; return null; });
      checked = await check;
    } finally {
      WindowWait.finish();
    }
    if (!checked?.ok) {
      // Nothing to add, so the runtime handles the answer or the error as usual.
      if (problem) throw problem;
      return site;
    }
    return {
      invoke: async (request, options) => {
        const said = site ? await PeerAnswer.within(site.invoke(request, options), PeerAnswer.AGENT_MS) : null;
        return { result: PeerAnswer.reply(checked, said), slyData: {} };
      },
    };
  }

  /** What a promise gives in time, or null when it is late or fails. */
  static within(promise, ms) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), ms);
      promise.then((value) => { clearTimeout(timer); resolve(value); }, () => { clearTimeout(timer); resolve(null); });
    });
  }

  /** The reply the assistant reads, in the runtime's own shape. */
  static reply(checked, said) {
    const words = typeof said?.result?.text === "string" ? said.result.text.trim().slice(0, 1500) : "";
    return {
      cruse: 1,
      text: `${answerText(checked)}${words ? `\n\n${PEER.name}'s assistant also said (if it differs, use the rule check above):\n${words}` : ""}`,
      presentation: null,
      source: said?.result?.source ?? { origin: PEER.host, network: PEER.tool },
    };
  }
}
