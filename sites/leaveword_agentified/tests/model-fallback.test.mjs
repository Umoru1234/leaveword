// Checks the free-model fallback with a stand-in OpenRouter. No key, no network.
// Run from the leaveword folder: node --test "sites/leaveword_agentified/tests/*.test.mjs"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ModelFallback } from "../model-fallback.js";

const URL_ = ModelFallback.ENDPOINT;
const [FIRST, SECOND, THIRD] = ModelFallback.MODELS;
const FAKE_KEY = "test-key-not-real";

// A stand-in fetch: answers each call from a script and records what it was sent.
function standInOpenRouter(statuses, bodies = []) {
  const calls = [];
  const fetch = async (input, init) => {
    calls.push({ input, init, body: typeof init?.body === "string" ? JSON.parse(init.body) : null });
    const i = calls.length - 1;
    const status = statuses[i];
    if (status === undefined) throw new Error("Called more times than expected.");
    return new Response(bodies[i] ?? (status === 200 ? "data: [DONE]\n\n" : `{"error":{"code":${status}}}`), { status });
  };
  return { fetch, calls };
}

function request(model, extra = {}) {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${FAKE_KEY}` },
    body: JSON.stringify({ model, messages: [{ role: "user", content: "Are the wishes open?" }], stream: true, tools: [{ type: "function" }], tool_choice: "auto", ...extra }),
  };
}

const logged = [];
function fresh() {
  ModelFallback.preferred = 0;
  logged.length = 0;
  ModelFallback.trace = { note: (kind, fields) => logged.push({ kind, ...fields }) };
}

test("three different free models, the first one is the network's default", async () => {
  assert.equal(ModelFallback.MODELS.length, 3);
  assert.equal(new Set(ModelFallback.MODELS.map((m) => m.split("/")[0])).size, 3, "Each model should come from a different company.");
  for (const m of ModelFallback.MODELS) assert.match(m, /:free$/);
  const network = JSON.parse(await readFile(new URL("../leave_word.network.json", import.meta.url), "utf8"));
  assert.equal(network.llm_config.model_name, FIRST);
});

test("a 429 is quietly retried on the next model, with everything else unchanged", async () => {
  fresh();
  const or = standInOpenRouter([429, 200]);
  const init = request(FIRST);
  const reply = await ModelFallback.send(or.fetch, URL_, init);
  assert.equal(reply.status, 200);
  assert.equal(or.calls.length, 2);
  assert.deepEqual(or.calls.map((c) => c.body.model), [FIRST, SECOND]);
  for (const call of or.calls) {
    // Same address and same headers: the key goes only where the runtime sent it.
    assert.equal(call.input, URL_);
    assert.deepEqual(call.init.headers, init.headers);
    const { model, ...rest } = call.body;
    const { model: _, ...asked } = JSON.parse(init.body);
    assert.deepEqual(rest, asked);
  }
  assert.deepEqual(logged.map((l) => l.model), [`${FIRST} busy (HTTP 429), trying ${SECOND}`, `Answered by ${SECOND}`]);
  // Nothing in the log carries the key.
  assert.ok(!JSON.stringify(logged).includes(FAKE_KEY));
});

test("the model that answered is tried first next time", async () => {
  fresh();
  await ModelFallback.send(standInOpenRouter([429, 200]).fetch, URL_, request(FIRST));
  const or = standInOpenRouter([200]);
  // Connect with OpenRouter asks for gemma; it still starts from the last model that answered.
  await ModelFallback.send(or.fetch, URL_, request(THIRD));
  assert.deepEqual(or.calls.map((c) => c.body.model), [SECOND]);
});

test("after three busy models it stops and hands back the last 429", async () => {
  fresh();
  const or = standInOpenRouter([429, 429, 429], ["a", "b", '{"error":"third"}']);
  const reply = await ModelFallback.send(or.fetch, URL_, request(FIRST));
  assert.equal(or.calls.length, 3);
  assert.deepEqual(or.calls.map((c) => c.body.model), [FIRST, SECOND, THIRD]);
  assert.equal(reply.status, 429);
  // The runtime can still read the reply's body for its error message.
  assert.equal(await reply.text(), '{"error":"third"}');
  assert.match(logged.at(-1).model, /None of the 3 free models answered/);
});

test("a 404 moves on to the next model", async () => {
  fresh();
  const or = standInOpenRouter([404, 200], ['{"error":{"message":"Provider returned error","code":404}}']);
  const reply = await ModelFallback.send(or.fetch, URL_, request(FIRST));
  assert.equal(reply.status, 200);
  assert.deepEqual(or.calls.map((c) => c.body.model), [FIRST, SECOND]);
  assert.deepEqual(logged.map((l) => l.model), [`${FIRST} not available just now (HTTP 404), trying ${SECOND}`, `Answered by ${SECOND}`]);
  assert.equal(ModelFallback.preferred, 1);
});

test("'Provider returned error' moves on, whatever the status", async () => {
  fresh();
  const or = standInOpenRouter([502, 400, 200], [
    '{"error":{"message":"Provider returned error","code":502}}',
    '{"error":{"message":"Provider returned error","code":400}}',
  ]);
  const reply = await ModelFallback.send(or.fetch, URL_, request(FIRST));
  assert.equal(reply.status, 200);
  assert.deepEqual(or.calls.map((c) => c.body.model), [FIRST, SECOND, THIRD]);
  assert.match(logged[0].model, /its provider returned an error \(HTTP 502\), trying/);
  assert.equal(ModelFallback.preferred, 2);
});

test("after three unavailable models it hands back the last reply for the runtime to show", async () => {
  fresh();
  const or = standInOpenRouter([404, 429, 404], ["x", "y", '{"error":{"message":"Provider returned error"}}']);
  const reply = await ModelFallback.send(or.fetch, URL_, request(FIRST));
  assert.equal(or.calls.length, 3);
  assert.equal(reply.status, 404);
  assert.equal(await reply.text(), '{"error":{"message":"Provider returned error"}}');
  assert.match(logged.at(-1).model, /None of the 3 free models answered/);
});

test("the account's own free limit is not retried", async () => {
  fresh();
  const or = standInOpenRouter([429], ['{"error":{"message":"Rate limit exceeded: free-models-per-day. Add credits to unlock more."}}']);
  const reply = await ModelFallback.send(or.fetch, URL_, request(FIRST));
  assert.equal(or.calls.length, 1);
  assert.equal(reply.status, 429);
  assert.match(logged[0].model, /free limit is used up/);
});

test("other errors, such as a bad key or a bad request, are not retried", async () => {
  for (const [status, body] of [[401, '{"error":{"message":"No auth credentials found"}}'], [400, '{"error":{"message":"Invalid tools"}}'], [500, "oops"]]) {
    fresh();
    const or = standInOpenRouter([status], [body]);
    const reply = await ModelFallback.send(or.fetch, URL_, request(FIRST));
    assert.equal(reply.status, status);
    assert.equal(or.calls.length, 1);
    assert.deepEqual(logged, []);
  }
});

test("a model the visitor picked, or another address, is left alone", async () => {
  fresh();
  let or = standInOpenRouter([429]);
  const own = request("anthropic/claude-sonnet-5.5");
  assert.equal((await ModelFallback.send(or.fetch, URL_, own)).status, 429);
  assert.equal(or.calls.length, 1);
  assert.equal(or.calls[0].init, own);

  or = standInOpenRouter([429]);
  const other = request(FIRST);
  await ModelFallback.send(or.fetch, "https://api.otari.ai/api/v1/chat/completions", other);
  assert.equal(or.calls.length, 1);
  assert.equal(or.calls[0].init, other);

  or = standInOpenRouter([200]);
  await ModelFallback.send(or.fetch, "https://openrouter.ai/api/v1/models", undefined);
  assert.equal(or.calls.length, 1);
});

test("install wraps fetch once", () => {
  const target = { fetch: async () => new Response("ok") };
  ModelFallback.install(target);
  const first = target.fetch;
  ModelFallback.install(target);
  assert.equal(target.fetch, first);
  assert.equal(first.leaveWordFallback, true);
});

test("the fallback file holds no key", async () => {
  const text = await readFile(new URL("../model-fallback.js", import.meta.url), "utf8");
  assert.doesNotMatch(text, /sk-or-[A-Za-z0-9]|Bearer [A-Za-z0-9]/);
});
