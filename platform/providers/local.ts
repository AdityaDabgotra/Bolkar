import { profile } from "./profile.ts";

export const presets = [
  { id: "lm-studio", name: "LM Studio", port: 1234 },
  { id: "llama-cpp", name: "llama.cpp server", port: 8080 },
  { id: "vllm", name: "vLLM", port: 8000 },
] as const;

const ollama = { id: "ollama", name: "Ollama", port: 11434 } as const;
export const localServers = [...presets, ollama] as const;

export function localRoot(preset: (typeof localServers)[number]) {
  const prefix = preset.id === "ollama" ? "" : "/v1";
  return `http://127.0.0.1:${preset.port}${prefix}`;
}

export function localProfile(args: readonly string[]) {
  const [id, model, ...options] = args;
  const preset = localServers.find((item) => item.id === id);
  if (!preset || !model) throw new Error("Select a local server and model");
  const seen = new Set<string>();
  let endpoint = localRoot(preset);
  for (const option of options) {
    const name = option.startsWith("--endpoint=") ? "--endpoint" : option;
    if (seen.has(name)) throw new Error("Duplicate profile option");
    if (option.startsWith("--endpoint=")) endpoint = option.slice("--endpoint=".length);
    else if (option !== "--tools" && option !== "--vision") throw new Error("Invalid option");
    seen.add(name);
  }
  return profile({
    protocol: preset.id === "ollama" ? "ollama" : "chat",
    model,
    endpoint,
    tools: seen.has("--tools"),
    images: seen.has("--vision"),
    local: true,
    inputPerMillion: 0,
    outputPerMillion: 0,
  });
}
