import assert from "node:assert/strict";
import test from "node:test";
import { collect, type Event, ModelError, type Request } from "../src/core/model.ts";
import { scripted } from "../src/core/scripted.ts";

const request: Request = {
  model: "test",
  parts: [{ kind: "text", text: "Find Search" }],
  mode: "tool",
  targets: ["search"],
};
const raw = '{"action":"highlight","target":"search"}';
const end: Event = { kind: "finish", reason: "stop" };
const tool = (delta: string, id = "one"): Event => ({ kind: "tool", id, name: "highlight", delta });
const tokens: Event = { kind: "usage", usage: { input: 3, output: 4 } };
const text = (delta: string): Event => ({ kind: "text", delta });

function run(events: Event[], mode: Request["mode"] = "tool") {
  return collect(scripted(events), { ...request, mode }, new AbortController().signal);
}

test("one tool can span fragments and return usage", async () => {
  const result = await run([tool(raw.slice(0, 20)), tool(raw.slice(20)), tokens, end]);
  assert.deepEqual(result, {
    kind: "proposal",
    proposal: { action: "highlight", target: "search" },
    usage: { input: 3, output: 4 },
  });
});

test("plain text never becomes a proposal and JSON uses the same schema", async () => {
  assert.deepEqual(await run([text(raw), end], "text"), { kind: "reply", text: raw });
  assert.deepEqual(await run([text(raw), end], "json"), await run([tool(raw), end]));
});

test("fail closed on ambiguous, incomplete, oversized or hostile streams", async () => {
  const cases: Event[][] = [
    [],
    [tool(raw)],
    [end],
    [text(raw), end],
    [tool(raw), end, end],
    [tool(raw), end, tokens],
    [tool(raw), tool(raw, "two"), end],
    [tool(raw), tool(raw), end],
    [tool(raw), text("ok"), end],
    [tool(raw), { kind: "finish", reason: "truncated" }],
    [tool(raw), tokens, tokens, end],
    [tool(raw), { kind: "usage", usage: { input: -1, output: 0 } }, end],
    [tool(raw), { kind: "error", code: "timeout" }],
    [tool("x".repeat(16385)), end],
    [...Array.from({ length: 1024 }, () => tool("")), tool(raw), end],
    [{ kind: "tool", id: "one", name: "delete", delta: raw }, end],
  ];
  for (const events of cases) await assert.rejects(run(events), ModelError);
});

test("neither fallback accepts multiple actions, unknown fields or stale targets", async () => {
  for (const value of [
    "bad",
    raw.slice(0, -1),
    raw.repeat(2),
    `[${raw}]`,
    raw.replace("search", "other"),
    raw.replace("highlight", "send"),
    raw.replace("}", ',"extra":true}'),
    raw.replace("}", ',"target":"search"}'),
  ]) {
    await assert.rejects(run([tool(value), end]), ModelError);
    await assert.rejects(run([text(value), end], "json"), ModelError);
  }
});

test("unsupported capabilities fail before opening the transport", async () => {
  const model = scripted([], { images: false, tools: false });
  const signal = new AbortController().signal;
  await assert.rejects(collect(model, request, signal), { code: "unsupported" });
  const image = { kind: "image", mediaType: "image/png", bytes: new Uint8Array([1]) } as const;
  const input: Request = { ...request, mode: "text", parts: [image] };
  await assert.rejects(collect(model, input, signal), { code: "unsupported" });
});

test("abort interrupts pending waits and no result escapes", { timeout: 2000 }, async () => {
  const model = scripted([tool(raw), { kind: "wait", milliseconds: 30000 }, end]);
  const controller = new AbortController();
  const result = collect(model, request, controller.signal);
  setTimeout(() => controller.abort(), 10);
  await assert.rejects(result, { name: "AbortError" });
  await assert.rejects(collect(model, request, controller.signal), { name: "AbortError" });
});
