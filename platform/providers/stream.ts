import type { IncomingMessage } from "node:http";
import { ModelError } from "../../src/core/model.ts";

export function valid(value: unknown): asserts value {
  if (!value) throw new ModelError("invalid");
}

export function record(value: unknown): Record<string, unknown> {
  valid(value && typeof value === "object" && !Array.isArray(value));
  return value as Record<string, unknown>;
}

export function checkResponse(response: IncomingMessage) {
  const status = response.statusCode;
  if (status === 200) return;
  response.destroy();
  if (status === 429 || status === 413) throw new ModelError("limit");
  if (status === 408 || status === 504) throw new ModelError("timeout");
  if (status === 404 || status === 501) throw new ModelError("unsupported");
  throw new ModelError("provider");
}

export async function* lines(response: IncomingMessage, signal: AbortSignal) {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let total = 0;
  let pending = "";
  for await (const chunk of response) {
    signal.throwIfAborted();
    valid(chunk instanceof Uint8Array);
    total += chunk.length;
    if (total > 2_097_152) throw new ModelError("limit");
    pending += decoder.decode(chunk, { stream: true });
    const split = pending.split("\n");
    pending = split.pop() ?? "";
    for (const line of split) {
      if (line.length > 65536) throw new ModelError("limit");
      yield line.replace(/\r$/, "");
    }
    if (pending.length > 65536) throw new ModelError("limit");
  }
  valid(!pending && !decoder.decode() && response.complete);
}

export async function* sse(response: IncomingMessage, signal: AbortSignal) {
  checkResponse(response);
  const mediaType = response.headers["content-type"]?.split(";")[0]?.trim().toLowerCase();
  valid(mediaType === "text/event-stream");
  let data = "";
  let count = 0;
  for await (const line of lines(response, signal)) {
    if (++count > 8192) throw new ModelError("limit");
    if (line === "") {
      if (data.length) yield data.slice(0, -1);
      data = "";
    } else if (line.startsWith("data:")) {
      data += line.slice(5).replace(/^ /, "") + "\n";
      if (data.length > 65536) throw new ModelError("limit");
    } else {
      valid(/^(?:event:|id:|retry:|:)/.test(line));
    }
  }
  valid(!data);
}

export function failure(error: unknown, signal: AbortSignal, deadline: AbortSignal) {
  signal.throwIfAborted();
  if (deadline.aborted) return new ModelError("timeout");
  if (error instanceof ModelError) return error;
  return new ModelError(error instanceof SyntaxError ? "invalid" : "provider");
}
