import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { anthropic } from "../platform/providers/anthropic.ts";
import { collect } from "../src/core/model.ts";
import { propose } from "../src/core/planner.ts";
import { event, serve, task } from "./provider-fixture.ts";

const mime = { "content-type": "text/event-stream" };
const noKey = async () => undefined;
const usage = { input_tokens: 8, cache_read_input_tokens: 2, output_tokens: 1 };
const start = event({ type: "message_start", message: { role: "assistant", usage } });
const stop = event({ type: "content_block_stop", index: 0 });
const end = event({ type: "message_stop" });

function finish(reason: string) {
  const delta = { stop_reason: reason };
  return event({ type: "message_delta", delta, usage: { output_tokens: 5 } }) + end;
}

function block(content: object) {
  return event({ type: "content_block_start", index: 0, content_block: content });
}

function fragment(text: string, index = 0) {
  const delta = { type: "input_json_delta", partial_json: text };
  return event({ type: "content_block_delta", index, delta });
}

const tool = block({ type: "tool_use", id: "tool_1", name: "highlight", input: {} });
const text = block({ type: "text", text: "" });
const part = (value: string) =>
  event({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: value } });

test("Messages authenticates and normalizes images, fragments and usage", async (t) => {
  const key = randomUUID();
  const secret = Buffer.from(key);
  let verified = false;
  const fixture = await serve((response, raw, request) => {
    const body = JSON.parse(raw);
    const source = body.messages[0].content[1].source;
    verified =
      request.url === "/fixture/v1/messages" &&
      request.headers["x-api-key"] === key &&
      request.headers["anthropic-version"] === "2023-06-01" &&
      !request.headers.authorization &&
      !raw.includes(key) &&
      body.model === task.model &&
      body.system.includes("untrusted") &&
      body.stream === true &&
      body.tool_choice.disable_parallel_tool_use === true &&
      body.tools[0].input_schema.properties.target.enum[0] === "search" &&
      source.type === "base64" &&
      source.media_type === "image/jpeg" &&
      source.data === "AQID";
    response.writeHead(200, mime);
    response.write(start + event({ type: "ping" }) + tool);
    response.write(fragment('{"action":"high'));
    response.write(fragment('light","target":"search"}'));
    response.end(stop + finish("tool_use"));
  });
  t.after(fixture.close);
  const settings = { ...fixture.settings, protocol: "anthropic" } as const;
  const model = anthropic(settings, async () => secret);
  const image = { kind: "image", mediaType: "image/jpeg", bytes: Uint8Array.of(1, 2, 3) } as const;
  const input = { ...task, parts: [...task.parts, image] };
  assert.deepEqual(await propose(model, input, AbortSignal.timeout(3000)), {
    kind: "proposal",
    proposal: { action: "highlight", target: "search" },
    usage: { input: 10, output: 5 },
  });
  assert.ok(verified && secret.every((v) => v === 0));
});

test("Messages handles text, throttling, private errors and malformed streams", async (t) => {
  const canary = randomUUID();
  let status = 200;
  let stream = start + text + part("Hi") + part("!") + stop + finish("end_turn");
  const fixture = await serve((response) => {
    response.writeHead(status, mime);
    response.end(stream);
  });
  t.after(fixture.close);
  const model = anthropic({ ...fixture.settings, protocol: "anthropic" }, noKey);
  const input = { ...task, mode: "text" } as const;
  const run = () => collect(model, input, AbortSignal.timeout(3000));
  assert.deepEqual(await run(), { kind: "reply", text: "Hi!", usage: { input: 10, output: 5 } });
  for (status of [429, 401, 500]) {
    stream = canary;
    const code = status === 429 ? "limit" : "provider";
    await assert.rejects(run(), { code, message: code });
  }
  status = 200;
  stream = start + event({ type: "error", error: { type: "rate_limit_error", message: canary } });
  await assert.rejects(run(), { code: "limit", message: "limit" });
  for (stream of [
    start + text + part(canary) + stop + finish("refusal"),
    start + text + part(canary) + stop + finish("max_tokens"),
    start + text + part(canary) + end,
    start + text + text,
    start + text + fragment(canary),
    start + text + part(canary) + stop,
  ]) {
    await assert.rejects(run(), { code: "invalid", message: "invalid" });
  }
  stream = start + tool + fragment(canary, 1) + stop + finish("tool_use");
  await assert.rejects(propose(model, task, AbortSignal.timeout(3000)), { code: "invalid" });
});

test("Messages abort closes an unfinished tool response", { timeout: 8000 }, async (t) => {
  const controller = new AbortController();
  const closed = Promise.withResolvers<void>();
  const fixture = await serve((response) => {
    response.writeHead(200, mime);
    response.once("close", () => closed.resolve());
    response.write(start + tool + fragment('{"action":'));
    setTimeout(() => controller.abort(), 40);
  });
  t.after(fixture.close);
  const model = anthropic({ ...fixture.settings, protocol: "anthropic" }, noKey);
  await assert.rejects(propose(model, task, controller.signal), { name: "AbortError" });
  await closed.promise;
});
