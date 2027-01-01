import assert from "node:assert/strict";
import test from "node:test";
import { credentialScope, endpoint, profile } from "../platform/providers/profile.ts";
import { publicAddress } from "../platform/providers/transport.ts";

const sample = {
  protocol: "chat",
  model: "local/q4:latest",
  endpoint: "http://localhost:9000/v1/",
  local: true,
  tools: false,
  images: true,
  inputPerMillion: 0,
  outputPerMillion: 0,
};

test("profile strips no unknown fields silently and binds an exact credential scope", () => {
  const item = profile(sample);
  assert.equal(item.endpoint, "http://127.0.0.1:9000/v1");
  assert.ok(Object.isFrozen(item));
  for (const replace of [
    { protocol: "other" },
    { apiKey: "forbidden" },
    { tools: 1 },
    { images: null },
    { inputPerMillion: -1 },
    { outputPerMillion: Number.NaN },
    { model: "../model" },
    { model: "x\nAuthorization" },
    { local: false },
  ]) {
    assert.throws(() => profile({ ...sample, ...replace }), /Invalid provider/);
  }
  for (const replace of [
    { endpoint: "http://127.0.0.1:9001/v1" },
    { endpoint: "http://localhost:9000/v2" },
    { protocol: "ollama" },
    { local: false, endpoint: "https://api.example.org/v1" },
  ]) {
    assert.notEqual(credentialScope(item), credentialScope(profile({ ...sample, ...replace })));
  }
});

test("local destinations are numeric loopback and cloud destinations require public HTTPS", () => {
  assert.equal(endpoint("http://[::1]:9000", true), "http://[::1]:9000");
  assert.equal(endpoint("https://api.example.org/v1", false), "https://api.example.org/v1");
  assert.throws(() => endpoint("https://api.example.org/v1", true));
  for (const url of [
    "http://api.example.org",
    "file:///system",
    "https://127.1",
    "http://0x7f000001",
    "http://localhost:0",
    "https://169.254.169.254",
    "https://x.localhost",
    "https://x.internal",
    "https://a:b@api.example.org",
    "https://api.example.org?key=value",
    "https://api.example.org/#key",
    "https://api.example.org/./v1",
    "https://api.example.org/%2f",
    "http://[::ffff:7f00:1]",
    "http://127.0.0.1:9000\\@example.org",
  ]) {
    for (const local of [true, false]) assert.throws(() => endpoint(url, local));
  }
  for (const ip of ["127.0.0.1", "192.168.1.1", "100.64.1.1", "169.254.169.254", "::1", "bad"]) {
    assert.equal(publicAddress(ip), false);
  }
  assert.equal(publicAddress("8.8.8.8"), true);
});
