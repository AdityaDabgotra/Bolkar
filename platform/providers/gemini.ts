import type { IncomingMessage } from "node:http";
import { type Event, ModelError, type Request, type Usage } from "../../src/core/model.ts";
import { instruction, parameters } from "../../src/core/planner.ts";
import { adapter } from "./adapter.ts";
import type { Profile } from "./profile.ts";
import { record, sse, valid } from "./stream.ts";
import type { KeyReader } from "./transport.ts";

function payload(input: Request) {
  const parts = input.parts.map((part) => {
    if (part.kind === "text") return { text: part.text };
    const data = Buffer.from(part.bytes).toString("base64");
    return { inlineData: { mimeType: part.mediaType, data } };
  });
  const fn = { name: "highlight", parametersJsonSchema: parameters(input.targets) };
  const config = { mode: "ANY", allowedFunctionNames: [fn.name] };
  return JSON.stringify({
    systemInstruction: { parts: [{ text: instruction(input) }] },
    contents: [{ role: "user", parts }],
    generationConfig: {
      maxOutputTokens: 1024,
      candidateCount: 1,
      ...(input.mode === "json" ? { responseMimeType: "application/json" } : {}),
    },
    ...(input.mode === "tool"
      ? {
          tools: [{ functionDeclarations: [fn] }],
          toolConfig: { functionCallingConfig: config },
        }
      : {}),
  });
}

function tokens(value: unknown) {
  valid(typeof value === "number" && Number.isSafeInteger(value) && value >= 0);
  return value;
}

function checkSafety(value: Record<string, unknown>) {
  valid(!value.blockReason);
  if (value.safetyRatings === undefined) return;
  valid(Array.isArray(value.safetyRatings));
  for (const rating of value.safetyRatings) valid(!record(rating).blocked);
}

async function* decode(
  response: IncomingMessage,
  signal: AbortSignal,
  mode: Request["mode"],
): AsyncGenerator<Event> {
  let finished = false;
  let called = false;
  let usage: Usage | undefined;
  for await (const data of sse(response, signal)) {
    signal.throwIfAborted();
    const frame = record(JSON.parse(data));
    if (frame.error) throw new ModelError("provider");
    if (frame.promptFeedback) checkSafety(record(frame.promptFeedback));
    if (frame.usageMetadata) {
      const info = record(frame.usageMetadata);
      const input = tokens(info.promptTokenCount);
      const output = tokens(info.candidatesTokenCount ?? 0) + tokens(info.thoughtsTokenCount ?? 0);
      const total = tokens(info.totalTokenCount ?? input + output);
      valid(total >= input + output);
      usage = { input, output: total - input };
    }
    if (!frame.candidates) {
      valid(frame.usageMetadata);
      continue;
    }
    valid(!finished && Array.isArray(frame.candidates) && frame.candidates.length === 1);
    const item = record(frame.candidates[0]);
    valid(item.index === 0 || item.index === undefined);
    checkSafety(item);
    if (item.finishReason) {
      valid(item.finishReason === "STOP");
      finished = true;
    }
    const content = record(item.content);
    valid(content.role === "model" && Array.isArray(content.parts));
    for (const entry of content.parts) {
      const part = record(entry);
      if (part.thought === true) {
        valid(typeof part.text === "string" && !part.functionCall);
        continue;
      }
      if (part.functionCall) {
        valid(mode === "tool" && !called && part.text === undefined);
        const fn = record(part.functionCall);
        valid(fn.name === "highlight");
        const args = record(fn.args);
        valid(Object.keys(args).length === 2 && args.action === "highlight");
        valid(typeof args.target === "string");
        called = true;
        yield { kind: "tool", id: "gemini", name: "highlight", delta: JSON.stringify(args) };
      } else {
        valid(typeof part.text === "string" && mode !== "tool");
        yield { kind: "text", delta: part.text };
      }
    }
  }
  valid(finished && (mode !== "tool" || called));
  if (usage) yield { kind: "usage", usage };
  yield { kind: "finish", reason: "stop" };
}

export function gemini(settings: Profile, read: KeyReader) {
  return adapter(settings, read, {
    protocol: "gemini",
    route: (model) => {
      valid(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(model));
      return `models/${model}:streamGenerateContent?alt=sse`;
    },
    payload,
    decode,
  });
}
