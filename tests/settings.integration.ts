import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { channel } from "node:diagnostics_channel";
import { once } from "node:events";
import { mkdtemp, readFile, unlink, rmdir } from "node:fs/promises";
import { createServer } from "node:http";
import type { Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { loadProfile, profile, saveProfile } from "../platform/providers/profile.ts";
import { post } from "../platform/providers/transport.ts";
import { vault } from "../platform/windows/vault.ts";

const configuration = {
  protocol: "chat",
  model: "local",
  local: true,
  images: false,
  tools: true,
  inputPerMillion: 0,
  outputPerMillion: 0,
};

test("Windows credential lifecycle uses a disposable fixture namespace and bounded pipes", async () => {
  const scope = `test/${randomUUID()}`;
  const native = join("native", "Vault", "bin", "Release", "net10.0-windows");
  const fixture = join("native", "Vault.Tests", "bin", "Release", "net10.0-windows");
  function execute(op: string, expected: number, key?: Buffer, target = scope, testBinary = false) {
    const binary = testBinary ? join(fixture, "Vault.Tests.exe") : join(native, "Vault.exe");
    const input = Buffer.concat([Buffer.from(`${op}${target}\n`), key ?? Buffer.alloc(0)]);
    const result = spawnSync(binary, [], { input, timeout: 10000, shell: false, maxBuffer: 4096 });
    input.fill(0);
    assert.equal(result.status, expected, op);
    assert.equal(result.stderr.length, 0);
    if (op !== "R" || expected !== 0) assert.equal(result.stdout.length, 0);
    return result.stdout;
  }
  const first = Buffer.from(randomBytes(24).toString("hex"));
  const second = Buffer.from(randomBytes(24).toString("hex"));
  execute("R", 3);
  try {
    execute("T", 1, first);
    execute("T", 0, first, scope, true);
    assert.ok(execute("R", 0).equals(first));
    execute("R", 3, undefined, `${scope}/other-origin`);
    execute("T", 0, second, scope, true);
    assert.ok(execute("R", 0).equals(second));
  } finally {
    first.fill(0);
    second.fill(0);
    execute("D", 0);
  }
  execute("R", 3);
  const item = profile({ ...configuration, endpoint: `http://localhost:9000/${randomUUID()}` });
  assert.equal(await vault(native).read(item), undefined);
});

test("profile round-trip and socket monitoring show only loopback, including on redirect", async () => {
  const dir = await mkdtemp(join(tmpdir(), "bolkar-provider-"));
  const path = join(dir, "provider.json");
  const canary = randomBytes(24).toString("hex");
  const observed: (string | undefined)[] = [];
  const sockets = channel("net.client.socket");
  const monitor = (event: unknown) => {
    const { socket } = event as { socket: Socket };
    socket.once("connect", () => observed.push(socket.remoteAddress));
  };
  let authorized = 0;
  const server = createServer((request, response) => {
    if (request.headers.authorization === `Bearer ${canary}`) authorized++;
    if (request.url === "/v1/redirect") {
      response.writeHead(307, { location: "https://example.invalid/" });
    }
    response.end("fixture");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  sockets.subscribe(monitor);
  try {
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const endpoint = `http://localhost:${address.port}/v1`;
    const item = profile({ ...configuration, endpoint });
    await saveProfile(path, item);
    const saved = await loadProfile(path);
    assert.deepEqual(saved, item);
    assert.ok(!(await readFile(path, "utf8")).includes(canary));
    await assert.rejects(saveProfile(path, { ...item, key: canary }), /Invalid provider/);
    assert.deepEqual(await loadProfile(path), item);
    const key = Buffer.from(canary);
    const signal = AbortSignal.timeout(5000);
    const response = await post(saved, "chat/completions", "{}", async () => key, signal);
    assert.equal(response.statusCode, 200);
    response.resume();
    await once(response, "end");
    assert.ok(key.every((v) => v === 0));
    await assert.rejects(
      post(saved, "redirect", "{}", async () => Buffer.from(canary), signal),
      /redirect blocked/,
    );
    await assert.rejects(post(saved, "//other", "{}", async () => Buffer.from(canary), signal));
    assert.equal(authorized, 2);
    assert.deepEqual(observed, ["127.0.0.1", "127.0.0.1"]);
  } finally {
    sockets.unsubscribe(monitor);
    server.close();
    await unlink(path);
    await rmdir(dir);
  }
});
