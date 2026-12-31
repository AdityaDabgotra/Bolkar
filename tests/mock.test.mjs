import assert from "node:assert/strict";
import test from "node:test";
import { mockTask } from "../src/core/mock.mjs";

test("produces one ordered, read-only guide", async () => {
  const events = [];
  for await (const event of mockTask("find-search", new AbortController().signal)) {
    events.push(event);
  }
  assert.deepEqual(
    events.map((event) => event.kind),
    ["observe", "guide", "finish"],
  );
  assert.ok(events[1]?.kind === "guide");
  assert.equal(events[1].target, "search");
});

test("malformed and unknown tasks never emit a step", async () => {
  for (const task of [null, false, {}, ["find-search"], "", "send", "<script>", "find-search "]) {
    await assert.rejects(mockTask(task, new AbortController().signal).next(), TypeError);
  }
});

test("abort before start or between steps suppresses further output", async () => {
  for (const count of [0, 1, 2]) {
    const controller = new AbortController();
    const stream = mockTask("find-search", controller.signal);
    for (let i = 0; i < count; i++) {
      await stream.next();
    }
    controller.abort();
    await assert.rejects(stream.next(), { name: "AbortError" });
    assert.equal((await stream.next()).done, true);
  }
});
