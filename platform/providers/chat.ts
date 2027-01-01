import type { IncomingMessage } from "node:http";
import { type Event, type Model, type Request, validateRequest } from "../../src/core/model.ts";
import { instruction, parameters } from "../../src/core/planner.ts";
import { type Profile, profile } from "./profile.ts";
import { failure, record, sse, valid } from "./stream.ts";
import { type KeyReader, post } from "./transport.ts";

function payload(input: Request) {
  const content = input.parts.map((part) => {
    if (part.kind === "text") return { type: "text", text: part.text };
    const url = `data:${part.mediaType};base64,${Buffer.from(part.bytes).toString("base64")}`;
    return { type: "image_url", image_url: { url } };
  });
  const message = content.every((part) => part.type === "text")
    ? content.map((part) => part.text).join("\n")
    : content;
  const tool = { name: "highlight", parameters: parameters(input.targets) };
  return JSON.stringify({
    model: input.model,
    stream: true,
    stream_options: { include_usage: true },
    messages: [
      { role: "system", content: instruction(input) },
      { role: "user", content: message },
    ],
    ...(input.mode === "tool"
      ? {
          tools: [{ type: "function", function: tool }],
          tool_choice: { type: "function", function: { name: tool.name } },
        }
      : {}),
  });
}

async function* decode(
  response: IncomingMessage,
  signal: AbortSignal,
  mode: Request["mode"],
): AsyncGenerator<Event> {
  let callId: string | undefined;
  let finished = false;
  let counted = false;
  for await (const data of sse(response, signal)) {
    signal.throwIfAborted();
    if (data === "[DONE]") {
      valid(finished);
      yield { kind: "finish", reason: "stop" };
      return;
    }
    const frame = record(JSON.parse(data));
    valid(!frame.error && Array.isArray(frame.choices) && frame.choices.length <= 1);
    if (frame.choices.length) {
      valid(!finished);
      const choice = record(frame.choices[0]);
      valid(choice.index === 0);
      const delta = record(choice.delta);
      valid(!delta.refusal && !delta.function_call);
      if (delta.content != null && delta.content !== "") {
        valid(typeof delta.content === "string" && mode !== "tool");
        yield { kind: "text", delta: delta.content };
      }
      if (delta.tool_calls != null) {
        valid(mode === "tool" && Array.isArray(delta.tool_calls) && delta.tool_calls.length === 1);
        const call = record(delta.tool_calls[0]);
        valid(call.index === 0 && (call.type === undefined || call.type === "function"));
        const fn = record(call.function);
        if (!callId) {
          valid(typeof call.id === "string" && /^[a-zA-Z0-9_-]{1,96}$/.test(call.id));
          valid(fn.name === "highlight");
          callId = call.id;
        } else {
          valid(call.id === undefined && fn.name === undefined);
        }
        valid(fn.arguments === undefined || typeof fn.arguments === "string");
        yield { kind: "tool", id: callId, name: "highlight", delta: fn.arguments ?? "" };
      }
      if (choice.finish_reason != null) {
        if (choice.finish_reason === "length") {
          yield { kind: "finish", reason: "truncated" };
          return;
        }
        valid(choice.finish_reason === (callId ? "tool_calls" : "stop"));
        valid(mode !== "tool" || callId);
        finished = true;
      }
    } else valid(frame.usage != null && finished);
    if (frame.usage != null) {
      valid(!counted);
      const usage = record(frame.usage);
      const input = usage.prompt_tokens;
      const output = usage.completion_tokens;
      valid(typeof input === "number" && Number.isSafeInteger(input) && input >= 0);
      valid(typeof output === "number" && Number.isSafeInteger(output) && output >= 0);
      counted = true;
      yield { kind: "usage", usage: { input, output } };
    }
  }
  valid(false);
}

export function chat(settings: Profile, read: KeyReader): Model {
  const item = profile(settings);
  valid(item.protocol === "chat");
  const model: Model = {
    capabilities: Object.freeze({ images: item.images, tools: item.tools }),
    async *stream(input, signal) {
      const deadline = AbortSignal.timeout(60000);
      const combined = AbortSignal.any([signal, deadline]);
      let response: IncomingMessage | undefined;
      try {
        signal.throwIfAborted();
        validateRequest(model, input);
        valid(input.model === item.model);
        valid(input.mode === "text" || input.targets.length > 0);
        response = await post(item, "chat/completions", payload(input), read, combined);
        yield* decode(response, combined, input.mode);
      } catch (error) {
        yield { kind: "error", code: failure(error, signal, deadline).code };
      } finally {
        response?.destroy();
      }
    },
  };
  return Object.freeze(model);
}
