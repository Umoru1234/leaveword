// Checks that Sam's time in an account site's window doesn't count toward a message's
// 90 seconds, with the runtime's own classes and a mocked clock. No network, no window.
// Run from the leaveword folder: node --test "sites/leaveword_agentified/tests/*.test.mjs"
import assert from "node:assert/strict";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { ActionBridgeClient } from "../runtime/action-transport.js";
import { DeadlineClock, OUT_OF_TIME } from "../runtime/runner.js";
import { WindowWait } from "../window-wait.js";

const HERE = "https://leaveword.pages.dev";
const BANK = "https://fernhill-bank.pages.dev";
WindowWait.install({ origin: HERE });

function reset(t) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  WindowWait.clocks.clear();
  WindowWait.open = 0;
  WindowWait.startedAt = null;
}

// A message's clock, as Engine.runTurn makes one.
function message() {
  const composition = { deadline: Date.now() + 90_000 };
  return { composition, clock: new DeadlineClock(composition) };
}

// A partner's window client. A port is set, so the runtime's connect() returns at once
// without a real window; dispose() closes it as it would.
function bankWindow() {
  const client = new ActionBridgeClient(`${BANK}/bridge/action-bridge`, "Fernhill Bank");
  client.port = { close() {}, postMessage() {} };
  return client;
}

test("without a partner window, the 90 seconds still run out", (t) => {
  reset(t);
  const { clock } = message();
  t.mock.timers.tick(89_000);
  assert.equal(clock.isUp(), false);
  t.mock.timers.tick(1_000);
  assert.equal(clock.signal.aborted, true);
  assert.equal(clock.signal.reason.message, OUT_OF_TIME);
  clock.end();
});

test("the time in Fernhill Bank's window doesn't count, and the message goes on after", async (t) => {
  reset(t);
  const { composition, clock } = message();
  t.mock.timers.tick(60_000); // the agents used 60 seconds before the window
  const client = bankWindow();
  await client.connect(true);
  assert.equal(WindowWait.open, 1);
  t.mock.timers.tick(200_000); // Sam reads and confirms for over 3 minutes
  assert.equal(clock.signal.aborted, false, "Nothing is stopped while Sam is in the window.");
  assert.equal(clock.isUp(), false);
  client.dispose(); // the window answered
  assert.equal(WindowWait.open, 0);
  assert.equal(composition.deadline, 1_000_000 + 90_000 + 200_000);
  // The agents still have the 30 seconds they had left.
  t.mock.timers.tick(29_000);
  assert.equal(clock.isUp(), false);
  t.mock.timers.tick(1_000);
  assert.equal(clock.signal.aborted, true);
  clock.end();
});

test("closing or cancelling the window ends the wait the same way, once", async (t) => {
  reset(t);
  const { composition, clock } = message();
  const client = bankWindow();
  await client.connect(true);
  t.mock.timers.tick(10_000);
  client.dispose();
  client.dispose(); // the runtime may dispose twice (abort, then finally)
  assert.equal(WindowWait.open, 0);
  assert.equal(composition.deadline, 1_000_000 + 90_000 + 10_000);
  clock.end();
});

test("a hidden frame (a read action) doesn't pause the clock", async (t) => {
  reset(t);
  const { composition, clock } = message();
  const client = bankWindow();
  await client.connect(false);
  assert.equal(WindowWait.open, 0);
  t.mock.timers.tick(5_000);
  client.dispose();
  assert.equal(composition.deadline, 1_000_000 + 90_000);
  clock.end();
});

test("the wait counts for at most 5 minutes", async (t) => {
  reset(t);
  const { composition, clock } = message();
  const client = bankWindow();
  await client.connect(true);
  t.mock.timers.tick(400_000);
  client.dispose();
  assert.equal(composition.deadline, 1_000_000 + 90_000 + WindowWait.LIMIT_MS);
  clock.end();
});

test("the window's answer may take 5 minutes, not the runtime's 3", async (t) => {
  reset(t);
  const client = bankWindow();
  client.popup = { close() {} };
  const reply = client.request("execute", { name: "carry_out_wish", args: {} });
  let outcome = null;
  reply.then(() => { outcome = "answered"; }, (error) => { outcome = error.message; });
  t.mock.timers.tick(180_000);
  await Promise.resolve();
  assert.equal(outcome, null, "Still waiting after 3 minutes.");
  t.mock.timers.tick(120_000);
  await Promise.resolve();
  assert.equal(outcome, WindowWait.TIMED_OUT);
});

test("other bridge requests keep the runtime's own limit", async (t) => {
  reset(t);
  const client = bankWindow();
  const reply = client.request("catalog");
  let outcome = null;
  reply.then(() => { outcome = "answered"; }, (error) => { outcome = error.message; });
  t.mock.timers.tick(15_000);
  await Promise.resolve();
  assert.match(outcome, /timed out/);
});

test("an account site's write gets 5 minutes; reads and Leave Word's own actions keep theirs", () => {
  const registry = new ActionRegistry();
  const remote = { base: BANK, network: "fernhill_bank" };
  const here = { base: HERE, network: "leave_word" };
  const schema = { type: "object", properties: {} };
  const run = async () => ({});
  const write = registry.register(remote, { name: "carry_out_wish", description: "d", inputSchema: schema, effect: "irreversible", availability: "bridge" }, run);
  const read = registry.register(remote, { name: "check_death_claim", description: "d", inputSchema: schema, effect: "read", availability: "bridge" }, run);
  const own = registry.register(here, { name: "record_result", description: "d", inputSchema: schema, effect: "write", execute: run });
  assert.equal(registry.entries.get(write).timeoutMs, WindowWait.LIMIT_MS);
  assert.equal(registry.entries.get(read).timeoutMs, 180_000);
  assert.equal(registry.entries.get(own).timeoutMs, 180_000);
});

test("install patches the runtime once", () => {
  const before = ActionBridgeClient.prototype.connect;
  WindowWait.install({ origin: HERE });
  assert.equal(ActionBridgeClient.prototype.connect, before);
});
