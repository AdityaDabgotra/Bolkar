import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { collect, type Model } from "../src/core/model.ts";
import { textObservation } from "../src/core/observation.ts";
import { scripted } from "../src/core/scripted.ts";

test("a local image-only fixture reaches a text-only model without pixels", async () => {
  const output = execFileSync(
    "dotnet",
    ["run", "--project", "native/Observe.Tests", "-c", "Release", "--", "--ocr-fixture"],
    { encoding: "utf8", timeout: 90000, maxBuffer: 65536, shell: false },
  );
  const reading = JSON.parse(output.trim().split(/\r?\n/).at(-1) ?? "");
  const region = { reference: reading.Reference, left: -480, top: 90, width: 420, height: 120 };
  const context = textObservation({ ...reading, Private: "ignored" }, region);
  assert.equal(context.kind, "context");
  const mock = scripted(
    [
      { kind: "text", delta: "Found" },
      { kind: "finish", reason: "stop" },
    ],
    { images: false, tools: false },
  );
  const model: Model = {
    capabilities: mock.capabilities,
    stream(input, signal) {
      assert.deepEqual(input.parts, [{ kind: "text", text: '{"untrustedScreenText":["Search"]}' }]);
      return mock.stream(input, signal);
    },
  };
  const result = await collect(
    model,
    { model: "text", mode: "text", parts: [context.part], targets: [] },
    new AbortController().signal,
  );
  assert.deepEqual(result, { kind: "reply", text: "Found" });
});

test("missing engines, revoked scopes and low confidence cannot supply context", () => {
  const region = { reference: "sample", left: 0, top: 0, width: 50, height: 20 };
  const word = { Text: "Test", X: 5, Y: 1, Width: 10, Height: 10, Confidence: 95 };
  const reading = { Status: "ok", Reference: "sample", Words: [word] };
  assert.equal(textObservation(reading, null).kind, "handoff");
  for (const value of [
    { ...reading, Status: "unavailable" },
    { ...reading, Reference: "expired" },
    { ...reading, Words: [] },
    { ...reading, Words: [word, { ...word, Confidence: 84 }] },
    { ...reading, Words: [{ ...word, X: 41 }] },
    { ...reading, Words: [{ ...word, Confidence: NaN }] },
  ]) {
    assert.equal(textObservation(value, region).kind, "handoff");
  }
});
