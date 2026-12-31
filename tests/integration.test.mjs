import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";

test("Node runs the complete fixture without provider credentials", () => {
  const stdout = execFileSync(process.execPath, ["scripts/demo.mjs"], {
    encoding: "utf8",
    env: { SystemRoot: process.env.SystemRoot, PATH: process.env.PATH },
    timeout: 10000,
  });
  assert.deepEqual(stdout.trim().split(/\r?\n/), [
    "observe Read the sample window",
    "guide Highlight the search field",
    "finish Found Search in the sample window",
  ]);
});
