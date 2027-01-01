import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { chat } from "../platform/providers/chat.ts";
import { presets } from "../platform/providers/local.ts";
import { loadProfile } from "../platform/providers/profile.ts";
import { propose } from "../src/core/planner.ts";
import { choice, end, serve, task } from "./provider-fixture.ts";

const execute = promisify(execFile);
const mime = { "content-type": "text/event-stream" };

for (const { id, name } of presets) {
  test(`${name} selection, probe, planning and cancellation`, { timeout: 25000 }, async (t) => {
    const root = await mkdtemp(join(tmpdir(), "bolkar-local-"));
    const path = join(root, "Bolkar", "provider.json");
    const run = (script: string, ...args: string[]) =>
      execute(process.execPath, [script, ...args], {
        env: { APPDATA: root, SystemRoot: process.env.SystemRoot },
        shell: false,
        timeout: 5000,
        maxBuffer: 4096,
      });
    const closed = Promise.withResolvers<void>();
    const received: string[] = [];
    let stage = "probe";
    const fixture = await serve((response, raw, request) => {
      const body = JSON.parse(raw);
      if (
        request.url === "/fixture/v1/chat/completions" &&
        request.headers.authorization === undefined &&
        body.model === "fixture" &&
        body.stream
      ) {
        received.push(stage);
      }
      response.writeHead(200, mime);
      if (stage === "abort") {
        response.once("close", () => closed.resolve());
        response.write(choice({ content: "first" }));
        return;
      }
      const proposal = '{"action":"highlight","target":"search"}';
      if (body.tools) {
        const fn = { name: "highlight", arguments: proposal };
        const call = { function: fn, index: 0, id: "local" };
        response.write(choice({ tool_calls: [call] }, "tool_calls"));
      } else if (stage === "probe") {
        response.write(choice({ content: "untrusted" }));
        response.write(choice({ content: " reply" }, "stop"));
      } else {
        response.write(choice({ content: proposal }, "stop"));
      }
      response.end(end);
    });
    t.after(fixture.close);
    const cli = "scripts/settings.mjs";
    const endpoint = `--endpoint=${fixture.settings.endpoint}`;
    const args = ["local", id, "fixture", endpoint];
    const listing = await run(cli, "list");
    assert.ok(listing.stdout.includes(name));
    await run(cli, ...args);
    t.after(async () => {
      await unlink(path);
      await rmdir(join(root, "Bolkar"));
      await rmdir(root);
    });
    const probe = await run("scripts/check-local.mjs");
    assert.equal(probe.stdout.trim(), "Local model replied");
    await assert.rejects(run(cli, ...args, "--endpoint=https://example.org"));
    for (const tools of [false, true]) {
      if (tools) await run(cli, ...args, "--tools");
      stage = tools ? "tool" : "json";
      const settings = await loadProfile(path);
      assert.equal(settings.tools, tools);
      const model = chat(settings, async () => undefined);
      const result = await propose(model, task, AbortSignal.timeout(3000));
      assert.deepEqual(result, {
        kind: "proposal",
        proposal: { action: "highlight", target: "search" },
      });
    }
    stage = "abort";
    const model = chat(await loadProfile(path), async () => undefined);
    const controller = new AbortController();
    const stream = model.stream({ ...task, mode: "text" }, controller.signal);
    const iterator = stream[Symbol.asyncIterator]();
    const first = await iterator.next();
    assert.deepEqual(first.value, { kind: "text", delta: "first" });
    controller.abort();
    await assert.rejects(iterator.next(), { name: "AbortError" });
    await closed.promise;
    assert.deepEqual(received, ["probe", "json", "tool", "abort"]);
  });
}
