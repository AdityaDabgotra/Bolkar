import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import electron from "electron";

test("helper disarms while the Electron main thread is blocked", () => {
  const result = spawnSync(String(electron), ["tests/frozen.cjs"], {
    timeout: 25000,
    encoding: "utf8",
    shell: false,
  });
  assert.equal(result.status, 23, result.stderr);
});
