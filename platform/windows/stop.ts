import { spawn } from "node:child_process";
import { join } from "node:path";

export function startWatchdog(onStop: () => void): Promise<() => void> {
  return new Promise((resolve, reject) => {
    const child = spawn(join(__dirname, "native", "Stop.exe"), [], {
      shell: false,
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
    });
    let ready = false;
    let closed = false;
    const heartbeat = setInterval(() => {
      if (!child.stdin.write(Uint8Array.of(1))) fail();
    }, 100);
    const startup = setTimeout(fail, 5000);

    function close() {
      closed = true;
      clearInterval(heartbeat);
      clearTimeout(startup);
      child.stdin.end();
    }

    function fail() {
      if (closed) return;
      close();
      if (ready) onStop();
      else reject(new Error("Emergency shortcut unavailable"));
    }

    child.once("error", fail);
    child.once("exit", fail);
    child.stdin.on("error", fail);
    child.stdout.on("error", fail);
    child.stdout.once("end", fail);
    let buffer = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      if (closed) return;
      buffer += chunk;
      if (buffer.length > 32 || ready) return fail();
      if (!buffer.includes("\n")) return;
      if (buffer.trim() !== "READY") return fail();
      ready = true;
      buffer = "";
      clearTimeout(startup);
      resolve(close);
    });
  });
}
