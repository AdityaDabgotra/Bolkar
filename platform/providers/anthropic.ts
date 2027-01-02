import type { IncomingMessage } from "node:http";
import { type Event, ModelError, type Request } from "../../src/core/model.ts";
import { instruction, parameters } from "../../src/core/planner.ts";
import { adapter } from "./adapter.ts";
import type { Profile } from "./profile.ts";
import { record, sse, valid } from "./stream.ts";
import type { KeyReader } from "./transport.ts";

function payload(input: Request) {
  const content = input.parts.map((part) => {
    if (part.kind === "text") return { type: "text", text: part.text };
    const data = Buffer.from(part.bytes).toString("base64");
    return {
      type: "image",
      source: { type: "base64", media_type: part.mediaType, data },
    };
  });
  const tool = {
    name: "highlight",
    description: "Propose one target for a visual hint.",
    input_schema: parameters(input.targets),
  };
  return JSON.stringify({
    model: input.model,
    max_tokens: 1024,
    stream: true,
    system: instruction(input),
    messages: [{ role: "user", content }],
    ...(input.mode === "tool"
      ? {
          tools: [tool],
          tool_choice: { type: "tool", name: tool.name, disable_parallel_tool_use: true },
        }
      : {}),
  });
}

function count(value: unknown) {
  valid(typeof value === "number" && Number.isSafeInteger(value) && value >= 0);
  return value;
}

async function* decode(
  response: IncomingMessage,
  signal: AbortSignal,
  mode: Request["mode"],
): AsyncGenerator<Event> {
  let input: number | undefined;
  let output = 0;
  let index = 0;
  let block: "tool" | "text" | undefined;
  let call: string | undefined;
  let ended = false;
  for await (const data of sse(response, signal)) {
    signal.throwIfAborted();
    const frame = record(JSON.parse(data));
    if (frame.type === "ping") continue;
    if (frame.type === "error") {
      const kind = record(frame.error).type;
      throw new ModelError(kind === "rate_limit_error" ? "limit" : "provider");
    }
    if (frame.type === "message_start") {
      valid(input === undefined);
      const message = record(frame.message);
      valid(message.role === "assistant");
      const usage = record(message.usage);
      const created = count(usage.cache_creation_input_tokens ?? 0);
      const cached = count(usage.cache_read_input_tokens ?? 0);
      input = count(count(usage.input_tokens) + created + cached);
      output = count(usage.output_tokens);
      continue;
    }
    valid(input !== undefined);
    if (frame.type === "message_stop") {
      valid(ended);
      yield { kind: "usage", usage: { input, output } };
      yield { kind: "finish", reason: "stop" };
      return;
    }
    valid(!ended);
    if (frame.type === "message_delta") {
      valid(!block && index > 0);
      const reason = record(frame.delta).stop_reason;
      valid(reason === (mode === "tool" ? "tool_use" : "end_turn"));
      valid(mode !== "tool" || call);
      const total = count(record(frame.usage).output_tokens);
      valid(total >= output);
      output = total;
      ended = true;
      continue;
    }
    valid(frame.index === index && index < 64);
    if (frame.type === "content_block_start") {
      valid(!block && !call);
      const start = record(frame.content_block);
      if (start.type === "tool_use") {
        valid(mode === "tool" && start.name === "highlight");
        valid(typeof start.id === "string" && /^[a-zA-Z0-9_-]{1,96}$/.test(start.id));
        valid(Object.keys(record(start.input)).length === 0);
        call = start.id;
        block = "tool";
      } else {
        valid(start.type === "text" && typeof start.text === "string");
        block = "text";
        if (mode !== "tool" && start.text) yield { kind: "text", delta: start.text };
      }
    } else if (frame.type === "content_block_delta") {
      valid(block);
      const delta = record(frame.delta);
      if (block === "tool") {
        valid(call && delta.type === "input_json_delta" && typeof delta.partial_json === "string");
        yield { kind: "tool", id: call, name: "highlight", delta: delta.partial_json };
      } else {
        valid(delta.type === "text_delta" && typeof delta.text === "string");
        if (mode !== "tool") yield { kind: "text", delta: delta.text };
      }
    } else {
      valid(frame.type === "content_block_stop" && block);
      block = undefined;
      index++;
    }
  }
  valid(false);
}

export function anthropic(settings: Profile, read: KeyReader) {
  return adapter(settings, read, {
    protocol: "anthropic",
    route: () => "messages",
    payload,
    decode,
  });
}
