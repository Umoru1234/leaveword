// Free-model fallback for OpenRouter. Leave Word's own code, not part of runtime/.
//
// Free models on OpenRouter are often busy (HTTP 429), and a free model's only provider
// is sometimes down (HTTP 404, or "Provider returned error"). This wraps the page's
// fetch so that a chat request to OpenRouter that gets such a reply is sent again,
// unchanged except for the model, to the next free model in MODELS. It remembers the model that
// last answered, so later calls start there.
//
// It never reads, stores or moves the key: each retry goes to the same OpenRouter address
// with the same headers the runtime gave the first try. It only steps in when the
// requested model is in MODELS, so a model the visitor picks in the settings is left alone.

export class ModelFallback {
  /** The only address this wrapper touches. */
  static ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

  /**
   * Free OpenRouter models that make tool calls, each run by a different company, so one
   * busy provider cannot block all three. Checked against OpenRouter's public model list
   * on 2026-12-24, each with a working provider. The first is the network's default model.
   */
  static MODELS = [
    "z-ai/glm-5.3:free",
    "nvidia/nemotron-3.5-lightning:free",
    "google/gemma-4-31b-it:free",
  ];

  /** Index in MODELS of the model that last answered. */
  static preferred = 0;

  /** The runtime's trace bus, once booted, for the execution log. */
  static trace = null;

  /**
   * Wrap target.fetch once.
   *
   * :param target: The object whose fetch to wrap (the window in a browser).
   */
  static install(target = globalThis) {
    if (target.fetch?.leaveWordFallback) return;
    const original = target.fetch.bind(target);
    const wrapped = (input, init) => ModelFallback.send(original, input, init);
    wrapped.leaveWordFallback = true;
    target.fetch = wrapped;
  }

  /**
   * A 429 caused by the account's own free allowance, which another model cannot fix.
   *
   * :param text: The body of the 429 reply.
   * :return: True for OpenRouter's free-models-per-day or per-minute limit.
   */
  static isAccountLimit(text) {
    return /free-models-per-(day|min)/i.test(text);
  }

  /**
   * Why a reply should go to the next model, or null when it should be handed back.
   *
   * :param status: The reply's HTTP status.
   * :param text: The reply's body.
   * :return: Plain words for the log, such as "busy (HTTP 429)", or null.
   */
  static retryReason(status, text) {
    if (status === 429) return "busy (HTTP 429)";
    if (status === 404) return "not available just now (HTTP 404)";
    if (status >= 400 && /provider returned error/i.test(text)) return `its provider returned an error (HTTP ${status})`;
    return null;
  }

  /**
   * Add one line to the execution log, shown under the LLM rows.
   *
   * :param text: What happened, in plain words.
   */
  static log(text) {
    ModelFallback.trace?.note("model_call", {
      model: text,
      routerHost: "openrouter.ai",
      keySource: "local BYOK (not shown)",
    });
  }

  /**
   * Send one request, trying the next free model after each busy or unavailable reply.
   *
   * :param original: The browser's own fetch.
   * :param input: The request address.
   * :param init: The request options.
   * :return: The first reply that is not retried, or the last reply.
   */
  static async send(original, input, init) {
    const url = typeof input === "string" ? input : input?.url ?? String(input);
    const method = String(init?.method || "GET").toUpperCase();
    if (url !== ModelFallback.ENDPOINT || method !== "POST" || typeof init?.body !== "string") {
      return original(input, init);
    }
    let body;
    try {
      body = JSON.parse(init.body);
    } catch {
      return original(input, init);
    }
    const models = ModelFallback.MODELS;
    if (!models.includes(body.model)) {
      return original(input, init);
    }
    // Start with the model that answered last, then go round the list once.
    const order = models.map((_, i) => models[(ModelFallback.preferred + i) % models.length]);
    let reply = null;
    for (let i = 0; i < order.length; i++) {
      const model = order[i];
      reply = await original(input, { ...init, body: JSON.stringify({ ...body, model }) });
      if (reply.ok) {
        ModelFallback.preferred = models.indexOf(model);
        ModelFallback.log(`Answered by ${model}`);
        return reply;
      }
      const text = await reply.clone().text().catch(() => "");
      const reason = ModelFallback.retryReason(reply.status, text);
      if (reason === null) return reply;
      if (reply.status === 429 && ModelFallback.isAccountLimit(text)) {
        ModelFallback.log(`${model}: your OpenRouter account's free limit is used up (HTTP 429). Another model would not help.`);
        return reply;
      }
      const next = order[i + 1];
      ModelFallback.log(next
        ? `${model} ${reason}, trying ${next}`
        : `${model} ${reason}. None of the ${models.length} free models answered; try again in a minute.`);
    }
    return reply;
  }
}
