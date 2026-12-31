import assert from "node:assert/strict";
import test from "node:test";
import { type Ports, runTask } from "../src/core/loop.ts";
import { collect } from "../src/core/model.ts";
import { scripted } from "../src/core/scripted.ts";

test("two streamed proposals are authorized, acted on and verified in order", async () => {
  const log: string[] = [];
  let revision = 0;
  let busy = false;
  const ports: Ports = {
    async observe() {
      log.push("observe");
      return { revision, targets: [`target-${revision}`], complete: revision === 2 };
    },
    async plan(view, _ceiling, signal) {
      log.push("plan");
      const target = view.targets[0];
      const model = scripted([
        { kind: "text", delta: JSON.stringify({ action: "highlight", target }) },
        { kind: "finish", reason: "stop" },
      ]);
      const parts = [{ kind: "text", text: "Use the next target" }] as const;
      const request = { parts, targets: view.targets, model: "fixture", mode: "json" } as const;
      const result = await collect(model, request, signal);
      assert.equal(result.kind, "proposal");
      return { proposal: result.proposal };
    },
    async authorize(view, action) {
      log.push("authorize");
      return view.targets.includes(action.target);
    },
    async act(_view, action) {
      assert.equal(busy, false);
      busy = true;
      log.push(action.target);
      await new Promise((resolve) => setTimeout(resolve, 2));
      revision += 1;
      busy = false;
    },
    async verify(before, after) {
      log.push("verify");
      return !busy && after.revision === before.revision + 1;
    },
  };
  const limits = {
    steps: 2,
    milliseconds: 5000,
    tokens: 20,
    cost: 0,
    reserve: { tokens: 10, cost: 0 },
  };
  const result = await runTask(ports, limits, new AbortController().signal);
  assert.equal(result.reason, "complete");
  assert.equal(result.verified, 2);
  assert.deepEqual(result.spent, { tokens: 20, cost: 0 });
  assert.deepEqual(log, [
    "observe",
    "plan",
    "authorize",
    "target-0",
    "observe",
    "verify",
    "plan",
    "authorize",
    "target-1",
    "observe",
    "verify",
  ]);
});
