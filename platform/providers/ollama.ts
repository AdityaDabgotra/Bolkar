import type { IncomingMessage } from "node:http";
import type { Event, Request } from "../../src/core/model.ts";
import { instruction, parameters } from "../../src/core/planner.ts";
import { adapter } from "./adapter.ts";
import type { Profile } from "./profile.ts";
import { checkResponse, lines, record, valid } from "./stream.ts";
import type { KeyReader } from "./transport.ts";

function payload(input: Request) {
  const text: string[] = [];
  const images: string[] = [];
  for (const part of input.parts) {
    if (part.kind === "text") text.push(part.text);
    else images.push(Buffer.from(part.bytes).toString("base64"));
  }
  const fn = { name: "highlight", parameters: parameters(input.targets) };
  return JSON.stringify({
    model: input.model,
    stream: true,
    messages: [
      { role: "system", content: instruction(input) },
      { role: "user", content: text.join("\n"), ...(images.length ? { images } : {}) },
    ],
    ...(input.mode === "json" ? { format: "json" } : {}),
    ...(input.mode === "tool" ? { tools: [{ type: "function", function: fn }] } : {}),
  });
}

async function* decode(
  response: IncomingMessage,
  signal: AbortSignal,
  mode: Request["mode"],
): AsyncGenerator<Event> {
  checkResponse(response);
  valid(response.headers["content-type"]?.split(";")[0]?.trim() === "application/x-ndjson");
  let calls = 0;
  let finished = false;
  let count = 0;
  for await (const line of lines(response, signal)) {
    signal.throwIfAborted();
    valid(!finished && ++count <= 4096);
    const frame = record(JSON.parse(line));
    valid(typeof frame.done === "boolean" && !("error" in frame));
    const delta = record(frame.message);
    valid(delta.role === "assistant");
    if (delta.content != null && delta.content !== "") {
      valid(mode !== "tool" && typeof delta.content === "string");
      yield { kind: "text", delta: delta.content };
    }
    if (delta.tool_calls != null) {
      valid(mode === "tool" && Array.isArray(delta.tool_calls) && delta.tool_calls.length === 1);
      const fn = record(record(delta.tool_calls[0]).function);
      valid(++calls === 1 && fn.name === "highlight");
      const args = record(fn.arguments);
      valid(Object.keys(args).length === 2 && args.action === "highlight");
      valid(typeof args.target === "string");
      yield { kind: "tool", id: "ollama", name: "highlight", delta: JSON.stringify(args) };
    }
    if (frame.done) {
      valid(frame.done_reason === "stop" || frame.done_reason === undefined);
      valid(mode !== "tool" || calls === 1);
      const input = frame.prompt_eval_count;
      const output = frame.eval_count;
      if (input !== undefined || output !== undefined) {
        valid(typeof input === "number" && Number.isSafeInteger(input) && input >= 0);
        valid(typeof output === "number" && Number.isSafeInteger(output) && output >= 0);
        yield { kind: "usage", usage: { input, output } };
      }
      finished = true;
    }
  }
  valid(finished);
  yield { kind: "finish", reason: "stop" };
}

export function ollama(settings: Profile, read: KeyReader) {
  if (settings.local) valid(!/[-:]cloud(?:$|[.:/-])/i.test(settings.model));
  return adapter(settings, read, { protocol: "ollama", route: () => "api/chat", payload, decode });
}
