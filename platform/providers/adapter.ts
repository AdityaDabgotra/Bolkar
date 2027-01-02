import type { IncomingMessage } from "node:http";
import { type Event, type Model, type Request, validateRequest } from "../../src/core/model.ts";
import { type Profile, profile } from "./profile.ts";
import { failure, valid } from "./stream.ts";
import { type KeyReader, post } from "./transport.ts";

type Wire = {
  protocol: Profile["protocol"];
  route: (model: string) => string;
  payload: (input: Request) => string;
  decode: (
    response: IncomingMessage,
    signal: AbortSignal,
    mode: Request["mode"],
  ) => AsyncIterable<Event>;
};

export function adapter(settings: Profile, read: KeyReader, wire: Wire): Model {
  const item = profile(settings);
  valid(item.protocol === wire.protocol);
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
        const path = wire.route(item.model);
        response = await post(item, path, wire.payload(input), read, combined);
        yield* wire.decode(response, combined, input.mode);
      } catch (error) {
        yield { kind: "error", code: failure(error, signal, deadline).code };
      } finally {
        response?.destroy();
      }
    },
  };
  return Object.freeze(model);
}
