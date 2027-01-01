export type Part =
  | { kind: "text"; text: string }
  | { kind: "image"; mediaType: "image/png" | "image/jpeg"; bytes: Uint8Array };

export type Request = {
  model: string;
  parts: readonly Part[];
  targets: readonly string[];
  mode: "tool" | "json" | "text";
};

export type Usage = { input: number; output: number };
export type Failure = "unsupported" | "invalid" | "limit" | "provider" | "timeout";
export type Event =
  | { kind: "text"; delta: string }
  | { kind: "tool"; id: string; name: string; delta: string }
  | { kind: "usage"; usage: Usage }
  | { kind: "error"; code: Failure }
  | { kind: "finish"; reason: "stop" | "truncated" };

export interface Model {
  readonly capabilities: { images: boolean; tools: boolean };
  stream(request: Request, signal: AbortSignal): AsyncIterable<Event>;
}

export type Proposal = { action: "highlight"; target: string };
export type Result = { usage?: Usage } & (
  | { kind: "reply"; text: string }
  | { kind: "proposal"; proposal: Proposal }
);

export class ModelError extends Error {
  readonly code: Failure;

  constructor(code: Failure) {
    super(code);
    this.code = code;
  }
}

function requireValid(condition: unknown, code: Failure = "invalid"): asserts condition {
  if (!condition) throw new ModelError(code);
}

const identifier = /^[a-zA-Z0-9_-]{1,96}$/;

export function validateRequest(model: Model, request: Request) {
  requireValid(request.model.trim() && request.model.length <= 256);
  requireValid(["tool", "json", "text"].includes(request.mode));
  requireValid(request.mode !== "tool" || model.capabilities.tools, "unsupported");
  requireValid(request.parts.length > 0 && request.parts.length <= 16, "limit");
  requireValid(request.targets.length <= 256, "limit");
  requireValid(request.targets.every((id) => typeof id === "string" && identifier.test(id)));
  requireValid(new Set(request.targets).size === request.targets.length);
  let text = 0;
  let bytes = 0;
  for (const part of request.parts) {
    if (part.kind === "text") {
      requireValid(typeof part.text === "string" && part.text.trim());
      text += part.text.length;
    } else {
      requireValid(part.kind === "image" && model.capabilities.images, "unsupported");
      requireValid(part.mediaType === "image/png" || part.mediaType === "image/jpeg");
      requireValid(part.bytes instanceof Uint8Array && part.bytes.length > 0);
      bytes += part.bytes.length;
    }
    requireValid(text <= 32768 && bytes <= 4194304, "limit");
  }
}

function parseProposal(raw: string, targets: ReadonlySet<string>): Proposal {
  // Flat ASCII-only identifiers. Reject duplicate properties, escapes and nested payloads.
  requireValid(!raw.includes("\\") && raw.split(":").length === 3);
  const value: unknown = JSON.parse(raw);
  requireValid(value !== null && typeof value === "object" && !Array.isArray(value));
  requireValid(Object.keys(value).length === 2);
  requireValid("action" in value && value.action === "highlight");
  requireValid("target" in value && typeof value.target === "string" && targets.has(value.target));
  return { action: "highlight", target: value.target };
}

export async function collect(
  model: Model,
  request: Request,
  signal: AbortSignal,
): Promise<Result> {
  signal.throwIfAborted();
  const mode = request.mode;
  const targets = new Set(request.targets);
  let count = 0;
  let done = false;
  let content = "";
  let callId: string | undefined;
  let usage: Usage | undefined;
  try {
    validateRequest(model, request);
    for await (const event of model.stream(request, signal)) {
      signal.throwIfAborted();
      requireValid(!done);
      count += 1;
      requireValid(count <= 1024, "limit");
      switch (event.kind) {
        case "text":
          requireValid(mode !== "tool" && typeof event.delta === "string");
          content += event.delta;
          break;
        case "tool":
          requireValid(mode === "tool" && event.name === "highlight");
          requireValid(typeof event.id === "string" && identifier.test(event.id));
          requireValid(callId === undefined || callId === event.id);
          requireValid(typeof event.delta === "string");
          callId = event.id;
          content += event.delta;
          break;
        case "usage": {
          const { input, output } = event.usage;
          requireValid(!usage && Number.isSafeInteger(input) && Number.isSafeInteger(output));
          requireValid(input >= 0 && output >= 0);
          usage = { input, output };
          break;
        }
        case "error":
          requireValid(
            ["unsupported", "invalid", "limit", "provider", "timeout"].includes(event.code),
          );
          throw new ModelError(event.code);
        case "finish":
          requireValid(event.reason === "stop");
          done = true;
          break;
        default:
          throw new ModelError("invalid");
      }
      requireValid(content.length <= 16384, "limit");
    }
    signal.throwIfAborted();
    requireValid(done && content.trim());
    const accounting = usage ? { usage } : {};
    if (mode === "text") return { kind: "reply", text: content, ...accounting };
    return { kind: "proposal", proposal: parseProposal(content, targets), ...accounting };
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof ModelError) throw error;
    throw new ModelError(error instanceof SyntaxError ? "invalid" : "provider");
  }
}
