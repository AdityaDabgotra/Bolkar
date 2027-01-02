import assert from "node:assert/strict";
import test from "node:test";
import { localProfile, presets } from "../platform/providers/local.ts";
import type { Profile } from "../platform/providers/profile.ts";
import { provider } from "../platform/providers/provider.ts";
import { collect } from "../src/core/model.ts";
import { textObservation } from "../src/core/observation.ts";
import { propose } from "../src/core/planner.ts";
import { choice, end, event, serve, task } from "./provider-fixture.ts";

const args = { action: "highlight", target: "search" };
const json = JSON.stringify(args);

function stream(protocol: Profile["protocol"], tool: boolean) {
  if (protocol === "ollama") {
    const calls = [{ function: { name: "highlight", arguments: args } }];
    const message = { role: "assistant", ...(tool ? { tool_calls: calls } : { content: json }) };
    return `${JSON.stringify({ message, done: true, done_reason: "stop" })}\n`;
  }
  if (protocol === "anthropic") {
    const usage = { input_tokens: 5, output_tokens: 1 };
    const message = { role: "assistant", usage };
    const start = { type: "tool_use", name: "highlight", id: "hint", input: {} };
    const content = tool ? start : { type: "text", text: "" };
    const fragment = { type: "input_json_delta", partial_json: json };
    const delta = tool ? fragment : { type: "text_delta", text: json };
    const reason = { stop_reason: tool ? "tool_use" : "end_turn" };
    return [
      event({ type: "message_start", message }),
      event({ type: "content_block_start", index: 0, content_block: content }),
      event({ type: "content_block_delta", index: 0, delta }),
      event({ type: "content_block_stop", index: 0 }),
      event({ type: "message_delta", delta: reason, usage: { output_tokens: 8 } }),
      event({ type: "message_stop" }),
    ].join("");
  }
  if (protocol === "gemini") {
    const part = tool ? { functionCall: { name: "highlight", args } } : { text: json };
    const content = { role: "model", parts: [part] };
    return event({ candidates: [{ content, finishReason: "STOP" }] });
  }
  const call = { index: 0, id: "hint", function: { name: "highlight", arguments: json } };
  if (tool) return choice({ tool_calls: [call] }, "tool_calls") + end;
  return choice({ content: json }, "stop") + end;
}

const profiles = ["chat", ...presets.map((item) => item.id), "ollama", "anthropic", "gemini"];
const routes = {
  chat: "chat/completions",
  ollama: "api/chat",
  anthropic: "messages",
  gemini: "models/fixture:streamGenerateContent?alt=sse",
};

for (const name of profiles) {
  test(`${name} retains profile, target scope and capability decisions`, async (t) => {
    const region = { reference: "search", left: 0, top: 0, width: 20, height: 20 };
    const word = { X: 1, Y: 1, Width: 8, Height: 8, Confidence: 98, Text: "Find" };
    const raw = { Status: "ok", Reference: "search", Words: [word], Private: "discard" };
    const observed = textObservation(raw, region);
    assert.equal(observed.kind, "context");
    const image = { kind: "image", mediaType: "image/png", bytes: Uint8Array.of(1, 2, 3) } as const;
    const received: string[] = [];
    let tools = false;
    let protocol: Profile["protocol"] = "chat";
    const fixture = await serve((response, body, request) => {
      const correct = request.url === `/fixture/v1/${routes[protocol]}`;
      const type = protocol === "ollama" ? "application/x-ndjson" : "text/event-stream";
      const matches = Boolean(JSON.parse(body).tools) === tools;
      const pixels = body.includes("AQID");
      if (correct && matches && !body.includes("discard") && body.includes("search")) {
        if (tools && pixels) received.push("visual");
        if (!tools && !pixels && body.includes("untrustedScreenText")) received.push("ocr");
      }
      response.writeHead(200, { "content-type": type });
      response.end(stream(protocol, tools));
    });
    t.after(fixture.close);
    const endpoint = fixture.settings.endpoint;
    const item = ["lm-studio", "llama-cpp", "vllm"].includes(name)
      ? localProfile([name, "fixture", `--endpoint=${endpoint}`])
      : { ...fixture.settings, protocol: name };
    protocol = item.protocol as Profile["protocol"];
    const signal = AbortSignal.timeout(5000);
    const reads: string[] = [];
    for (tools of [false, true]) {
      const settings = { ...item, protocol, images: tools, tools };
      const model = provider(settings, async (active) => {
        reads.push(active.endpoint);
        return undefined;
      });
      settings.endpoint = "http://127.0.0.1:1/other";
      if (!tools) {
        const input = { ...task, parts: [image], mode: "text" } as const;
        await assert.rejects(collect(model, input, signal), { code: "unsupported" });
        await assert.rejects(collect(model, { ...task, mode: "tool" }, signal), {
          code: "unsupported",
        });
        assert.equal(reads.length, 0);
      }
      const parts = [...task.parts, tools ? image : observed.part];
      const result = await propose(model, { ...task, parts }, signal);
      assert.equal(result.kind, "proposal");
      assert.deepEqual(result.proposal, args);
    }
    assert.deepEqual(reads, [endpoint, endpoint]);
    assert.deepEqual(received, ["ocr", "visual"]);
  });
}
