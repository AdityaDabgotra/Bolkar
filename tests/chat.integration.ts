import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { chat } from "../platform/providers/chat.ts";
import { collect } from "../src/core/model.ts";
import { propose } from "../src/core/planner.ts";
import { choice, end, event, serve, task } from "./provider-fixture.ts";

const noKey = async () => undefined;
const mime = { "content-type": "text/event-stream" };

test("chat sends one image, streams split Unicode and accounts for final usage", async (t) => {
  const canary = randomUUID();
  let valid = false;
  const fixture = await serve((response, raw, request) => {
    const body = JSON.parse(raw);
    valid =
      request.method === "POST" &&
      request.url === "/fixture/v1/chat/completions" &&
      request.headers.authorization === `Bearer ${canary}` &&
      body.model === "fixture" &&
      body.stream === true &&
      body.stream_options.include_usage === true &&
      body.messages[0].role === "system" &&
      body.messages[0].content.includes("untrusted") &&
      body.messages[1].content[1].image_url.url === "data:image/png;base64,AQID" &&
      !raw.includes(canary);
    response.writeHead(200, mime);
    const bytes = Buffer.from(choice({ content: "नमस्ते" }));
    const boundary = bytes.indexOf("न") + 1;
    response.write(bytes.subarray(0, boundary));
    setImmediate(() => {
      response.write(bytes.subarray(boundary));
      response.write(choice({ content: "!" }, "stop"));
      response.write(event({ choices: [], usage: { prompt_tokens: 21, completion_tokens: 3 } }));
      response.end(end);
    });
  });
  t.after(fixture.close);
  const model = chat(fixture.settings, async () => Buffer.from(canary));
  const result = await collect(
    model,
    {
      ...task,
      mode: "text",
      parts: [
        ...task.parts,
        { kind: "image", mediaType: "image/png", bytes: Uint8Array.of(1, 2, 3) },
      ],
    },
    AbortSignal.timeout(5000),
  );
  assert.ok(valid);
  assert.deepEqual(result, { kind: "reply", text: "नमस्ते!", usage: { input: 21, output: 3 } });
});

test("one fragmented tool call and text-only JSON produce the same validated proposal", async (t) => {
  const modes: string[] = [];
  const fixture = await serve((response, raw) => {
    const body = JSON.parse(raw);
    response.writeHead(200, mime);
    if (body.tools) {
      modes.push(body.tools[0].function.name);
      const fn = { name: "highlight", arguments: '{"action":"highlight",' };
      const call = { index: 0, id: "call_one", type: "function", function: fn };
      response.write(choice({ tool_calls: [call] }));
      const tail = { index: 0, function: { arguments: '"target":"search"}' } };
      response.write(choice({ tool_calls: [tail] }, "tool_calls"));
    } else {
      if (
        typeof body.messages[1].content === "string" &&
        body.messages[0].content.includes("JSON")
      ) {
        modes.push("json");
      }
      response.write(choice({ content: '{"action":"highlight","target":"search"}' }, "stop"));
    }
    response.end(end);
  });
  t.after(fixture.close);
  for (const tools of [true, false]) {
    const model = chat({ ...fixture.settings, tools, images: false }, noKey);
    assert.deepEqual(await propose(model, task, AbortSignal.timeout(5000)), {
      kind: "proposal",
      proposal: { action: "highlight", target: "search" },
    });
  }
  assert.deepEqual(modes, ["highlight", "json"]);
});

test("provider errors, incomplete events and forged calls stay inert", async (t) => {
  let status = 200;
  let payload = "";
  const fixture = await serve((response) => {
    response.writeHead(status, mime);
    response.end(payload);
  });
  t.after(fixture.close);
  const model = chat({ ...fixture.settings, tools: false }, noKey);
  for (const [http, code] of [
    [401, "provider"],
    [429, "limit"],
    [504, "timeout"],
    [501, "unsupported"],
  ] as const) {
    status = http;
    payload = "private upstream secret";
    await assert.rejects(propose(model, task, AbortSignal.timeout(5000)), { code, message: code });
  }
  status = 200;
  const ok = '{"action":"highlight","target":"search"}';
  for (const data of [
    choice({ content: ok }, "stop"),
    choice({ content: ok }) + end,
    choice({ content: ok }, "length") + end,
    choice({ content: ok.replace("search", "send") }, "stop") + end,
    choice({ content: ok }, "stop") + choice({ content: ok }, "stop") + end,
    "data: {\n\n",
    event({ error: "private" }),
    event({ choices: [{}, {}] }),
  ]) {
    payload = data;
    await assert.rejects(propose(model, task, AbortSignal.timeout(5000)), { code: "invalid" });
  }
  payload = choice({ tool_calls: [{}, {}] }, "tool_calls") + end;
  const tools = chat(fixture.settings, noKey);
  await assert.rejects(propose(tools, task, AbortSignal.timeout(5000)), { code: "invalid" });
  payload = choice({ content: "a".repeat(70000) }, "stop") + end;
  await assert.rejects(propose(model, task, AbortSignal.timeout(5000)), { code: "limit" });
});

test("abort tears down the pending socket without completing a tool", {
  timeout: 8000,
}, async (t) => {
  const controller = new AbortController();
  const closed = Promise.withResolvers<void>();
  const fixture = await serve((response) => {
    response.writeHead(200, mime);
    response.once("close", () => closed.resolve());
    const fn = { name: "highlight", arguments: '{"action":' };
    response.write(choice({ tool_calls: [{ index: 0, id: "one", function: fn }] }));
    setTimeout(() => controller.abort(), 50);
  });
  t.after(fixture.close);
  const model = chat(fixture.settings, noKey);
  await assert.rejects(propose(model, task, controller.signal), { name: "AbortError" });
  await closed.promise;
});
