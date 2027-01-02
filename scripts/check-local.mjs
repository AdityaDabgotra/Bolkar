import { join } from "node:path";
import { provider } from "../platform/providers/provider.ts";
import { loadProfile } from "../platform/providers/profile.ts";
import { collect } from "../src/core/model.ts";

try {
  const root = process.env.APPDATA;
  if (!root || process.argv.length !== 2) throw new Error();
  const item = await loadProfile(join(root, "Bolkar", "provider.json"));
  if (!item.local || !["ollama", "chat"].includes(item.protocol)) throw new Error();
  const model = provider(item, async () => undefined);
  await collect(
    model,
    {
      model: item.model,
      mode: "text",
      parts: [{ kind: "text", text: "Reply with one word to confirm you are ready." }],
      targets: [],
    },
    AbortSignal.timeout(30000),
  );
  console.log("Local model replied");
} catch {
  console.error("Local check failed. Check the selected local profile and server.");
  process.exitCode = 1;
}
