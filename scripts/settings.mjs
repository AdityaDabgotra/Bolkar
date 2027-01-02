import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { localProfile, localRoot, localServers } from "../platform/providers/local.ts";
import { loadProfile, saveProfile } from "../platform/providers/profile.ts";
import { vault } from "../platform/windows/vault.ts";

try {
  const appData = process.env.APPDATA;
  if (!appData || process.platform !== "win32") throw new Error();
  const dir = join(appData, "Bolkar");
  const path = join(dir, "provider.json");
  const keys = vault(join(import.meta.dirname, "..", "dist", "vault"));
  const [, , command, ...args] = process.argv;
  if (command === "list" && !args.length) {
    for (const item of localServers) {
      console.log(`${item.id}  ${item.name}  ${localRoot(item)}`);
    }
  } else {
    if (command === "local" || (command === "save" && args.length === 1 && args[0])) {
      const data = command === "local" ? localProfile(args) : await loadProfile(args[0] ?? "");
      await mkdir(dir, { recursive: true });
      await saveProfile(path, data);
    } else if (command === "key" && !args.length) {
      await keys.edit(await loadProfile(path));
    } else if (command === "remove-key" && !args.length) {
      await keys.remove(await loadProfile(path));
    } else throw new Error();
    console.log("Provider settings updated");
  }
} catch {
  console.error("Settings unchanged or unavailable. Check the profile and Windows helper.");
  process.exitCode = 1;
}
