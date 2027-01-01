import { spawn } from "node:child_process";
import { join } from "node:path";
import { credentialScope, type Profile } from "../providers/profile.ts";

export function vault(root: string) {
  function run(item: Profile, op: "R" | "P" | "D"): Promise<Buffer | undefined> {
    const scope = credentialScope(item);
    return new Promise((resolve, reject) => {
      const child = spawn(join(root, "Vault.exe"), [], {
        shell: false,
        windowsHide: true,
        stdio: ["pipe", "pipe", "ignore"],
        timeout: op === "P" ? 120000 : 5000,
      });
      const bytes = Buffer.alloc(2048);
      let used = 0;
      let failed = false;
      function fail() {
        if (failed) return;
        failed = true;
        bytes.fill(0);
        child.kill();
        reject(new Error("Credential operation failed"));
      }
      child.once("error", fail);
      child.stdin.on("error", fail);
      child.stdout.on("error", fail);
      child.stdout.on("data", (chunk: Buffer) => {
        if (failed || used + chunk.length > bytes.length || op !== "R") fail();
        else used += chunk.copy(bytes, used);
        chunk.fill(0);
      });
      child.once("close", (code) => {
        if (failed) return;
        if (op === "R" && code === 0 && used > 0) resolve(bytes.subarray(0, used));
        else if (!used && code === (op === "R" ? 3 : 0)) resolve(undefined);
        else fail();
      });
      child.stdin.end(`${op}${scope}\n`);
    });
  }

  return {
    edit: async (item: Profile) => {
      await run(item, "P");
    },
    remove: async (item: Profile) => {
      await run(item, "D");
    },
    read: (item: Profile) => run(item, "R"),
  };
}
