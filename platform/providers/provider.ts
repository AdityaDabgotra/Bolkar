import { anthropic } from "./anthropic.ts";
import { chat } from "./chat.ts";
import { gemini } from "./gemini.ts";
import { ollama } from "./ollama.ts";
import { type Profile, profile } from "./profile.ts";
import type { KeyReader } from "./transport.ts";

const adapters = Object.freeze({ chat, ollama, anthropic, gemini });

export function provider(settings: Profile, read: KeyReader) {
  const item = profile(settings);
  return adapters[item.protocol](item, read);
}
