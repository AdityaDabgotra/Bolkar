import assert from "node:assert/strict";
import test from "node:test";
import { type Limits, type Ports, runTask } from "../src/core/loop.ts";

const limits: Limits = {
  tokens: 24,
  cost: 6,
  reserve: { tokens: 8, cost: 2 },
  steps: 3,
  milliseconds: 1000,
};
const signal = new AbortController().signal;
const proposal = { action: "highlight", target: "box" } as const;

function fixture() {
  let actions = 0;
  let calls = 0;
  const ports: Ports = {
    async observe() {
      return { revision: actions, targets: ["box"], complete: actions === 2 };
    },
    async plan() {
      calls += 1;
      return { proposal };
    },
    async authorize() {
      return true;
    },
    async act() {
      actions += 1;
    },
    async verify(before, after) {
      return after.revision === before.revision + 1;
    },
  };
  return { ports, calls: () => calls, actions: () => actions };
}

test("limits independently prevent the second request", async () => {
  for (const [name, value] of [
    ["tokens", 15],
    ["steps", 1],
    ["cost", 3],
  ] as const) {
    const { ports, calls, actions } = fixture();
    const result = await runTask(ports, { ...limits, [name]: value }, signal);
    assert.equal(result.reason, name);
    assert.equal(calls(), 1);
    assert.equal(actions(), 1);
    assert.equal(result.verified, 1);
  }
});

test("unknown charges are retained and a known lower charge frees capacity", async () => {
  const { ports } = fixture();
  ports.plan = async () => ({ proposal, actual: { tokens: 1, cost: 1 } });
  const result = await runTask(ports, { ...limits, tokens: 9, cost: 3 }, signal);
  assert.equal(result.reason, "complete");
  assert.deepEqual(result.spent, { tokens: 2, cost: 2 });
});

test("deadline expires before the next plan and interrupts an unresponsive port", async () => {
  const { ports, calls } = fixture();
  let time = 0;
  ports.verify = async () => {
    time = 1000;
    return true;
  };
  const report = await runTask(ports, limits, signal, () => time);
  assert.equal(report.reason, "time");
  assert.equal(calls(), 1);
  ports.plan = () => new Promise(() => {});
  const stalled = await runTask(ports, { ...limits, milliseconds: 25 }, signal);
  assert.equal(stalled.reason, "time");
  assert.deepEqual(stalled.spent, limits.reserve);
});

test("a false verification overrides an apparent success", async () => {
  const { ports, calls } = fixture();
  ports.verify = async (_before, after) => !after.complete;
  const result = await runTask(ports, limits, signal);
  assert.equal(result.reason, "unverified");
  assert.equal(result.verified, 1);
  assert.equal(calls(), 2);
});

test("invalid reports, stale targets and denied actions cannot dispatch", async () => {
  const { ports, actions } = fixture();
  for (const cost of [-1, 5, NaN, Infinity, 0.1]) {
    ports.plan = async () => ({ proposal, actual: { tokens: 1, cost } });
    assert.equal((await runTask(ports, limits, signal)).reason, "invalid");
  }
  ports.plan = async () => ({ proposal: { ...proposal, target: "other" } });
  assert.equal((await runTask(ports, limits, signal)).reason, "denied");
  ports.plan = async () => ({ proposal });
  ports.authorize = async () => false;
  assert.equal((await runTask(ports, limits, signal)).reason, "denied");
  assert.equal(actions(), 0);
});

test("uncertain actions are never retried and aborted plans cannot dispatch", async () => {
  const { ports, calls, actions } = fixture();
  ports.act = async () => {
    throw new Error("unknown outcome");
  };
  assert.equal((await runTask(ports, limits, signal)).reason, "failed");
  assert.equal(calls(), 1);
  const controller = new AbortController();
  ports.plan = async () => {
    controller.abort();
    return { proposal };
  };
  assert.equal((await runTask(ports, limits, controller.signal)).reason, "aborted");
  assert.equal(actions(), 0);
});
