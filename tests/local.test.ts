import assert from "node:assert/strict";
import test from "node:test";
import { localProfile } from "../platform/providers/local.ts";

test("local presets start keyless with conservative capability flags", () => {
  for (const [name, port] of [
    ["lm-studio", 1234],
    ["llama-cpp", 8080],
    ["vllm", 8000],
  ] as const) {
    const item = localProfile([name, "local/q4:latest"]);
    assert.equal(item.endpoint, `http://127.0.0.1:${port}/v1`);
    assert.equal(item.local, true);
    assert.equal(item.tools, false);
    assert.equal(item.images, false);
    assert.equal(item.inputPerMillion + item.outputPerMillion, 0);
    const edited = localProfile([name, "vision-model", "--tools", "--vision"]);
    assert.equal(edited.model, "vision-model");
    assert.ok(edited.tools && edited.images);
  }
});

test("preset overrides stay local and reject ambiguous options", () => {
  for (const options of [
    ["--endpoint=https://example.com/v1"],
    ["--endpoint=http://192.168.0.1"],
    ["--endpoint=http://localhost", "--endpoint=http://127.0.0.1"],
    ["--tools", "--tools"],
    ["--api-key=forbidden"],
    ["--vision=off"],
  ]) {
    assert.throws(() => localProfile(["lm-studio", "fixture", ...options]));
  }
  assert.throws(() => localProfile(["unknown", "fixture"]));
  assert.throws(() => localProfile(["vllm"]));
});

test("Ollama uses the native root and shares the local-only checks", () => {
  const item = localProfile(["ollama", "model:latest", "--tools"]);
  assert.equal(item.endpoint, "http://127.0.0.1:11434");
  assert.equal(item.protocol, "ollama");
  assert.ok(item.local && item.tools && !item.images);
  assert.throws(() => localProfile(["ollama", "model", "--endpoint=https://example.org"]));
});
