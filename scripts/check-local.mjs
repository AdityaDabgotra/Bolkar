import { join } from "node:path";
import { chat } from "../platform/providers/chat.ts";
import { ollama } from "../platform/providers/ollama.ts";
import { loadProfile } from "../platform/providers/profile.ts";
import { collect } from "../src/core/model.ts";

try {
  const root = process.env.APPDATA;
  if (!root || process.argv.length !== 2) throw new Error();
  const item = await loadProfile(join(root, "Bolkar", "provider.json"));
  if (!item.local) throw new Error();
  const create = item.protocol === "ollama" ? ollama : chat;
  const model = create(item, async () => undefined);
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
