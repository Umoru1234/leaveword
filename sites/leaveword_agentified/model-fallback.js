// Free-model fallback for OpenRouter. Leave Word's own code, not part of runtime/.
//
// Free models on OpenRouter are often busy and answer HTTP 429. This wraps the page's
// fetch so that a chat request to OpenRouter that gets a 429 is sent again, unchanged
// except for the model, to the next free model in MODELS. It remembers the model that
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
   * on 2026-12-23. The first is the network's default model.
   */
  static MODELS = [
    "z-ai/glm-5.3:free",
    "nvidia/nemotron-3-ultra-550b-a55b:free",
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
   * Send one request, trying the next free model after each 429.
   *
   * :param original: The browser's own fetch.
   * :param input: The request address.
   * :param init: The request options.
   * :return: The first reply that is not a 429, or the last 429.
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
      if (reply.status !== 429) {
        if (reply.ok) {
          ModelFallback.preferred = models.indexOf(model);
          ModelFallback.log(`Answered by ${model}`);
        }
        return reply;
      }
      const text = await reply.clone().text().catch(() => "");
      if (ModelFallback.isAccountLimit(text)) {
        ModelFallback.log(`${model}: your OpenRouter account's free limit is used up (HTTP 429). Another model would not help.`);
        return reply;
      }
      const next = order[i + 1];
      ModelFallback.log(next
        ? `${model} busy (HTTP 429), trying ${next}`
        : `${model} busy (HTTP 429). All ${models.length} free models are busy; try again in a minute.`);
    }
    return reply;
  }
}
