import { setTimeout as delay } from "node:timers/promises";
import type { Event, Model, Request } from "./model.ts";

type Step = Event | { kind: "wait"; milliseconds: number };

export function scripted(
  steps: readonly Step[],
  capabilities = { images: true, tools: true },
): Model {
  return {
    capabilities,
    async *stream(_request: Request, signal: AbortSignal) {
      signal.throwIfAborted();
      for (const step of steps) {
        signal.throwIfAborted();
        if (step.kind === "wait") {
          await delay(step.milliseconds, undefined, { signal });
        } else {
          yield step;
        }
      }
    },
  };
}
