import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { gemini } from "../platform/providers/gemini.ts";
import { collect } from "../src/core/model.ts";
import { propose } from "../src/core/planner.ts";
import { event, serve, task } from "./provider-fixture.ts";

const mime = { "content-type": "text/event-stream" };
const proposal = { action: "highlight", target: "search" };
const fn = { functionCall: { name: "highlight", args: proposal } };

function candidate(parts: object[], finishReason?: string) {
  const content = { role: "model", parts };
  return event({ candidates: [{ index: 0, content, finishReason }] });
}

test("Gemini sends authenticated inline images and normalizes a single tool", async (t) => {
  const key = randomUUID();
  let checked = false;
  const fixture = await serve((response, raw, request) => {
    const body = JSON.parse(raw);
    const blob = body.contents[0].parts[1].inlineData;
    checked =
      request.url === "/fixture/v1/models/gemini-2.5-demo:streamGenerateContent?alt=sse" &&
      !request.headers.authorization &&
      request.headers["x-goog-api-key"] === key &&
      !raw.includes(key) &&
      body.systemInstruction.parts[0].text.includes("untrusted") &&
      blob.data === "AQID" &&
      blob.mimeType === "image/png" &&
      body.tools[0].functionDeclarations[0].name === "highlight" &&
      body.toolConfig.functionCallingConfig.allowedFunctionNames[0] === "highlight";
    response.writeHead(200, mime);
    response.write(candidate([{ thought: true, text: "internal" }]));
    response.write(candidate([fn], "STOP"));
    const usage = { promptTokenCount: 8, candidatesTokenCount: 4, thoughtsTokenCount: 2 };
    response.end(event({ usageMetadata: { ...usage, totalTokenCount: 14 } }));
  });
  t.after(fixture.close);
  const settings = { ...fixture.settings, protocol: "gemini", model: "gemini-2.5-demo" } as const;
  const model = gemini(settings, async () => Buffer.from(key));
  const image = { kind: "image", mediaType: "image/png", bytes: Uint8Array.of(1, 2, 3) } as const;
  const input = { ...task, model: settings.model, parts: [...task.parts, image] };
  assert.deepEqual(await propose(model, input, AbortSignal.timeout(5000)), {
    kind: "proposal",
    proposal,
    usage: { input: 8, output: 6 },
  });
  assert.ok(checked);
});

test("Gemini blocks unsafe streams, extra calls, path injection and raw errors", async (t) => {
  let status = 200;
  const privateText = randomUUID();
  let data = candidate([{ text: "O" }]) + candidate([{ text: "K" }], "STOP");
  const fixture = await serve((response) => {
    response.writeHead(status, mime);
    response.end(data);
  });
  t.after(fixture.close);
  const settings = { ...fixture.settings, protocol: "gemini" } as const;
  const model = gemini(settings, async () => undefined);
  const signal = AbortSignal.timeout(5000);
  const text = await collect(model, { ...task, mode: "text" }, signal);
  assert.deepEqual(text, { kind: "reply", text: "OK" });
  for (data of [
    event({ promptFeedback: { blockReason: "SAFETY" } }),
    candidate([fn]) + candidate([], "SAFETY"),
    candidate([fn], "STOP") + event({ promptFeedback: { blockReason: "BLOCKLIST" } }),
    candidate([fn], "MAX_TOKENS"),
    candidate([fn]),
    candidate([fn, fn], "STOP"),
    event({ candidates: [{ safetyRatings: [{ blocked: true }] }] }),
  ]) {
    await assert.rejects(propose(model, task, signal), { code: "invalid" });
  }
  data = event({ error: { message: privateText } });
  for (status of [200, 429, 500]) {
    const code = status === 429 ? "limit" : "provider";
    await assert.rejects(propose(model, task, signal), { code, message: code });
  }
  let reads = 0;
  const path = "models/unapproved";
  const invalid = gemini({ ...settings, model: path }, async () => {
    reads++;
    return undefined;
  });
  await assert.rejects(propose(invalid, { ...task, model: path }, signal), { code: "invalid" });
  assert.equal(reads, 0);
});

test("Gemini cancels a partial response at the socket", { timeout: 8000 }, async (t) => {
  const controller = new AbortController();
  const closed = Promise.withResolvers<void>();
  const fixture = await serve((response) => {
    response.writeHead(200, mime);
    response.once("close", () => closed.resolve());
    response.write(candidate([fn]));
    setTimeout(() => controller.abort(), 50);
  });
  t.after(fixture.close);
  const settings = { ...fixture.settings, protocol: "gemini" } as const;
  const model = gemini(settings, async () => undefined);
  await assert.rejects(propose(model, task, controller.signal), { name: "AbortError" });
  await closed.promise;
});
