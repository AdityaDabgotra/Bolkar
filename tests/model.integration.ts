import assert from "node:assert/strict";
import test from "node:test";
import { collect, type Model, type Request } from "../src/core/model.ts";
import { scripted } from "../src/core/scripted.ts";

test("image and text reach one provider and its delayed response is assembled", async () => {
  const request: Request = {
    model: "fixture",
    mode: "text",
    parts: [
      { kind: "text", text: "What is visible?" },
      { kind: "image", mediaType: "image/png", bytes: new Uint8Array([137, 80, 78, 71]) },
    ],
    targets: [],
  };
  const fixture = scripted([
    { kind: "text", delta: "Search " },
    { kind: "wait", milliseconds: 1 },
    { kind: "text", delta: "box" },
    { kind: "finish", reason: "stop" },
  ]);
  let received = false;
  const model: Model = {
    capabilities: fixture.capabilities,
    stream(input, signal) {
      assert.deepEqual(input.parts, request.parts);
      received = true;
      return fixture.stream(input, signal);
    },
  };
  const result = await collect(model, request, new AbortController().signal);
  assert.equal(received, true);
  assert.deepEqual(result, { kind: "reply", text: "Search box" });
});

test("transport failures never echo raw provider errors", async () => {
  const model: Model = {
    capabilities: { images: false, tools: false },
    stream() {
      throw new Error("fixture-private-body");
    },
  };
  const parts = [{ kind: "text", text: "Sample" }] as const;
  const request: Request = { model: "fixture", mode: "text", parts, targets: [] };
  await assert.rejects(collect(model, request, new AbortController().signal), {
    code: "provider",
    message: "provider",
  });
});
