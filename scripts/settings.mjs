import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { loadProfile, saveProfile } from "../platform/providers/profile.ts";
import { vault } from "../platform/windows/vault.ts";

try {
  const appData = process.env.APPDATA;
  if (!appData || process.platform !== "win32") throw new Error();
  const dir = join(appData, "Bolkar");
  const path = join(dir, "provider.json");
  const keys = vault(join(import.meta.dirname, "..", "dist", "native"));
  const [, , command, ...args] = process.argv;
  if (command === "save" && args.length === 1 && args[0]) {
    const data = await loadProfile(args[0]);
    await mkdir(dir, { recursive: true });
    await saveProfile(path, data);
  } else if (command === "key" && !args.length) {
    await keys.edit(await loadProfile(path));
  } else if (command === "remove-key" && !args.length) {
    await keys.remove(await loadProfile(path));
  } else throw new Error();
  console.log("Provider settings updated");
} catch {
  console.error("Settings unchanged or unavailable. Check the profile and Windows helper.");
  process.exitCode = 1;
}
