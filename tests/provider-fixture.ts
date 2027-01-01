import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { profile } from "../platform/providers/profile.ts";

export async function serve(
  respond: (response: ServerResponse, body: string, request: IncomingMessage) => void,
) {
  const server = createServer((request, response) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk: string) => {
      body += chunk;
    });
    request.once("end", () => respond(response, body, request));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const settings = profile({
    protocol: "chat",
    endpoint: `http://127.0.0.1:${address.port}/fixture/v1`,
    model: "fixture",
    images: true,
    tools: true,
    local: true,
    inputPerMillion: 0,
    outputPerMillion: 0,
  });
  return {
    settings,
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}

export function event(value: unknown) {
  return `data: ${JSON.stringify(value)}\r\n\r\n`;
}

export function choice(delta: unknown, reason: string | null = null) {
  return event({ choices: [{ index: 0, delta, finish_reason: reason }] });
}

export const end = "data: [DONE]\n\n";
export const task = {
  model: "fixture",
  parts: [{ kind: "text", text: "Find search" }],
  targets: ["search"],
} as const;
