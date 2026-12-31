import assert from "node:assert/strict";
import test from "node:test";
import { demoLimits } from "../src/core/demo.ts";
import type { Plan, Ports } from "../src/core/loop.ts";
import { Session } from "../src/core/session.ts";

const plan: Plan = { proposal: { action: "highlight", target: "box" } };
function fixture() {
  let observations = 0;
  let actions = 0;
  const ports: Ports = {
    async observe() {
      observations += 1;
      return { revision: observations, targets: ["box"], complete: actions === 1 };
    },
    async plan() {
      return plan;
    },
    async authorize() {
      return true;
    },
    async act() {
      actions += 1;
    },
    async verify() {
      return true;
    },
  };
  return { ports, observations: () => observations, actions: () => actions };
}

test("first edit revokes a pending plan and blocks resume before submission", async () => {
  const session = new Session();
  const old = fixture();
  const start = Promise.withResolvers<AbortSignal>();
  const reply = Promise.withResolvers<Plan>();
  old.ports.plan = async (_view, _ceiling, signal) => {
    start.resolve(signal);
    return reply.promise;
  };
  const task = session.submit(old.ports, demoLimits);
  const signal = await start.promise;
  session.edit();
  assert.equal(signal.aborted, true);
  assert.equal(await session.resume(old.ports), undefined);
  const fresh = fixture();
  const result = session.submit(fresh.ports, demoLimits);
  reply.resolve(plan);
  assert.equal(await task, undefined);
  assert.equal((await result)?.reason, "complete");
  assert.equal(old.actions(), 0);
  assert.equal(fresh.actions(), 1);
});

test("pause rejects late approval and resume requires fresh observation", async () => {
  const session = new Session();
  const { ports, actions, observations } = fixture();
  const waiting = Promise.withResolvers<void>();
  const permission = Promise.withResolvers<boolean>();
  ports.authorize = async () => {
    waiting.resolve();
    return permission.promise;
  };
  const first = session.submit(ports, demoLimits);
  await waiting.promise;
  session.pause();
  permission.resolve(true);
  assert.equal(await first, undefined);
  assert.equal(actions(), 0);
  assert.equal(observations(), 1);
  ports.authorize = async () => true;
  assert.equal((await session.resume(ports))?.reason, "complete");
  assert.equal(observations(), 3);
  assert.equal(actions(), 1);
});

test("stop invalidates pending authorization and cannot be resumed", async () => {
  const session = new Session();
  const { ports, actions } = fixture();
  const started = Promise.withResolvers<void>();
  const approval = Promise.withResolvers<boolean>();
  ports.authorize = async () => {
    started.resolve();
    return approval.promise;
  };
  const pending = session.submit(ports, demoLimits);
  await started.promise;
  session.stop();
  approval.resolve(true);
  assert.equal(await pending, undefined);
  assert.equal(await session.resume(ports), undefined);
  assert.equal(actions(), 0);
});

test("resume conserves attempts even while the aborted request unwinds", async () => {
  const session = new Session();
  const { ports, actions } = fixture();
  const waiting = Promise.withResolvers<void>();
  ports.plan = () => {
    waiting.resolve();
    return new Promise(() => {});
  };
  const first = session.submit(ports, { ...demoLimits, steps: 1 });
  await waiting.promise;
  session.pause();
  const second = session.resume(ports);
  assert.equal(await first, undefined);
  assert.equal((await second)?.reason, "steps");
  assert.equal(actions(), 0);
});
