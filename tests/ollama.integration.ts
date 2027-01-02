import assert from "node:assert/strict";
import test from "node:test";
import { ollama } from "../platform/providers/ollama.ts";
import type { Profile } from "../platform/providers/profile.ts";
import { runTask } from "../src/core/loop.ts";
import { collect } from "../src/core/model.ts";
import { propose } from "../src/core/planner.ts";
import { serve, task } from "./provider-fixture.ts";

const mime = { "content-type": "application/x-ndjson" };
const noKey = async () => undefined;
const native = (item: Profile) => ({ ...item, protocol: "ollama" as const });
const proposal = { action: "highlight", target: "search" };
const fn = { name: "highlight", arguments: proposal };
const done = { done: true, done_reason: "stop", prompt_eval_count: 12, eval_count: 4 };

function frame(delta: object, meta: object = {}) {
  const message = { role: "assistant", content: "", ...delta };
  return `${JSON.stringify({ message, done: false, ...meta })}\n`;
}

test("Ollama image, streamed reply, object tool and text fallback", async (t) => {
  const received: string[] = [];
  const fixture = await serve((response, raw, request) => {
    const body = JSON.parse(raw);
    response.writeHead(200, mime);
    if (request.url !== "/fixture/v1/api/chat" || !body.stream || request.headers.authorization) {
      response.end();
      return;
    }
    if (body.messages[1].images?.[0] === "AQID") {
      received.push("image");
      response.write(frame({ content: "Hel", thinking: "internal" }));
      response.end(frame({ content: "lo" }, done));
    } else if (body.tools?.[0].function.name === "highlight") {
      received.push("tool");
      response.write(frame({ tool_calls: [{ function: fn }] }));
      response.end(frame({}, done));
    } else if (body.format === "json") {
      received.push("json");
      response.end(frame({ content: JSON.stringify(proposal) }, done));
    } else response.end();
  });
  t.after(fixture.close);
  const settings = native(fixture.settings);
  const model = ollama(settings, noKey);
  let reads = 0;
  const stopped = ollama(settings, async () => {
    reads++;
    return undefined;
  });
  await assert.rejects(propose(stopped, task, AbortSignal.abort()), { name: "AbortError" });
  assert.equal(reads, 0);
  const signal = AbortSignal.timeout(5000);
  const usage = { input: 12, output: 4 };
  const image = { kind: "image", mediaType: "image/png", bytes: Uint8Array.of(1, 2, 3) } as const;
  const input = { ...task, mode: "text", parts: [...task.parts, image] } as const;
  assert.deepEqual(await collect(model, input, signal), { kind: "reply", text: "Hello", usage });
  for (const tools of [true, false]) {
    const provider = ollama({ ...settings, images: false, tools }, noKey);
    await assert.rejects(collect(provider, input, signal), { code: "unsupported" });
    const result = await propose(provider, task, signal);
    assert.deepEqual(result, { kind: "proposal", proposal, usage });
  }
  assert.throws(() => ollama({ ...settings, model: "remote:cloud" }, noKey));
  assert.deepEqual(received, ["image", "tool", "json"]);
});

test("Ollama failures never reach desktop input", { timeout: 15000 }, async (t) => {
  const controller = new AbortController();
  const closed = Promise.withResolvers<void>();
  let scenario = "missing";
  const call = frame({ tool_calls: [{ function: fn }] });
  const fixture = await serve((response) => {
    if (scenario === "missing") {
      response.writeHead(404);
      response.end('{"error":"model missing with private text"}');
      return;
    }
    response.writeHead(200, mime);
    response.write(call);
    if (scenario === "cancel") {
      response.once("close", () => closed.resolve());
      setTimeout(() => controller.abort(), 50);
      return;
    }
    if (scenario === "duplicate") response.write(call);
    if (scenario === "error") response.write('{"error":"private message"}\n');
    if (scenario !== "incomplete") response.write(frame({}, done));
    response.end();
  });
  t.after(fixture.close);
  const model = ollama(native(fixture.settings), noKey);
  await assert.rejects(propose(model, task, AbortSignal.timeout(3000)), {
    code: "unsupported",
    message: "unsupported",
  });
  const effects: string[] = [];
  const reserve = { tokens: 50, cost: 0 };
  const limits = { steps: 1, tokens: 100, cost: 0, milliseconds: 3000, reserve };
  for (scenario of ["missing", "incomplete", "duplicate", "error", "cancel", "offline"]) {
    if (scenario === "offline") fixture.close();
    const report = await runTask(
      {
        async observe() {
          return { revision: 1, complete: false, targets: task.targets };
        },
        async plan(_view, _ceiling, signal) {
          const result = await propose(model, task, signal);
          assert.equal(result.kind, "proposal");
          return { proposal: result.proposal };
        },
        async authorize() {
          effects.push("approve");
          return true;
        },
        async act() {
          effects.push("input");
        },
        async verify() {
          return true;
        },
      },
      limits,
      scenario === "cancel" ? controller.signal : AbortSignal.timeout(5000),
    );
    assert.equal(report.reason, scenario === "cancel" ? "aborted" : "failed", scenario);
    if (scenario === "cancel") await closed.promise;
    assert.deepEqual(effects, []);
  }
});
