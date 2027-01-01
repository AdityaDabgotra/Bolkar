import { randomUUID } from "node:crypto";
import { open, rename, writeFile } from "node:fs/promises";

export const protocols = ["chat", "ollama", "anthropic", "gemini"] as const;
export type Profile = Readonly<{
  protocol: (typeof protocols)[number];
  endpoint: string;
  model: string;
  local: boolean;
  images: boolean;
  tools: boolean;
  inputPerMillion: number;
  outputPerMillion: number;
}>;

function check(value: unknown): asserts value {
  if (!value) throw new Error("Invalid provider settings");
}

export function endpoint(raw: string, local: boolean) {
  check(typeof raw === "string" && raw.length <= 768 && typeof local === "boolean");
  check(
    /^https?:\/\/(?:[a-z0-9.-]+|\[::1\])(?::[1-9]\d{0,4})?(?:\/[A-Za-z0-9_.~-]+)*\/?$/.test(raw),
  );
  check(!/\/\.{1,2}(?:\/|$)/.test(raw));
  const parsed = URL.parse(raw);
  check(parsed);
  const host = parsed.hostname;
  const authority = raw.split("/")[2]?.replace(/:\d+$/, "");
  check(authority === host);
  if (local) {
    check(host === "127.0.0.1" || host === "[::1]" || host === "localhost");
    if (host === "localhost") parsed.hostname = "127.0.0.1";
  } else {
    check(parsed.protocol === "https:" && host.length <= 253);
    check(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host));
    check(!/\.(?:localhost|local|internal|lan|home|onion)$/.test(host));
  }
  return parsed.href.replace(/\/$/, "");
}

function rate(value: unknown): asserts value is number {
  check(typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1_000_000);
}

export function profile(data: unknown): Profile {
  check(typeof data === "object" && data !== null && !Array.isArray(data));
  const fields = [
    "protocol",
    "endpoint",
    "model",
    "local",
    "images",
    "tools",
    "inputPerMillion",
    "outputPerMillion",
  ];
  check(
    Object.keys(data).length === fields.length && fields.every((key) => Object.hasOwn(data, key)),
  );
  const value = data as Profile;
  check(protocols.includes(value.protocol));
  check(
    typeof value.model === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,255}$/.test(value.model),
  );
  check(!value.model.includes("..") && !value.model.includes("//"));
  check(typeof value.tools === "boolean" && typeof value.images === "boolean");
  rate(value.inputPerMillion);
  rate(value.outputPerMillion);
  return Object.freeze({
    protocol: value.protocol,
    endpoint: endpoint(value.endpoint, value.local),
    model: value.model,
    local: value.local,
    tools: value.tools,
    images: value.images,
    inputPerMillion: value.inputPerMillion,
    outputPerMillion: value.outputPerMillion,
  });
}

export function credentialScope(data: Profile): string {
  const item = profile(data);
  return `${item.protocol}/${item.endpoint}`;
}

export async function saveProfile(path: string, data: unknown) {
  const value = profile(data);
  const temp = `${path}.${randomUUID()}`;
  await writeFile(temp, JSON.stringify(value), { flag: "wx", mode: 0o600 });
  await rename(temp, path);
}

export async function loadProfile(path: string) {
  const file = await open(path, "r");
  try {
    const bytes = Buffer.alloc(4097);
    const { bytesRead } = await file.read(bytes);
    check(bytesRead > 0 && bytesRead < bytes.length);
    return profile(JSON.parse(bytes.toString("utf8", 0, bytesRead)));
  } catch {
    throw new Error("Invalid provider settings");
  } finally {
    await file.close();
  }
}
