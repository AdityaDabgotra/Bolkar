import { lookup } from "node:dns/promises";
import { request as http, type IncomingMessage } from "node:http";
import { request as https } from "node:https";
import { BlockList, isIPv4 } from "node:net";
import { type Profile, profile } from "./profile.ts";

const reserved = new BlockList();
for (const cidr of [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "168.63.129.16/32",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.88.99.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/3",
]) {
  const [address, bits] = cidr.split("/");
  if (address) reserved.addSubnet(address, Number(bits));
}

export function publicAddress(address: string) {
  return isIPv4(address) && !reserved.check(address);
}

export type KeyReader = (item: Profile) => Promise<Buffer | undefined>;

function denied(): never {
  throw new Error("Provider connection denied");
}

export async function post(
  settings: Profile,
  route: string,
  body: string,
  read: KeyReader,
  signal: AbortSignal,
): Promise<IncomingMessage> {
  const item = profile(settings);
  if (item.protocol === "gemini") {
    if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(item.model)) denied();
    if (route !== `models/${item.model}:streamGenerateContent?alt=sse`) denied();
  } else if (!/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(route)) denied();
  if (route.length > 512 || Buffer.byteLength(body) > 8 * 1024 * 1024) denied();
  signal.throwIfAborted();
  const url = new URL(`${item.endpoint}/${route}`);
  const host = url.hostname;
  if (!item.local) {
    const result = await lookup(host, { family: 4 });
    if (!publicAddress(result.address)) denied();
    // Pin this exact address. Verify TLS against the original hostname.
    url.hostname = result.address;
  }
  signal.throwIfAborted();
  const secret = await read(item);
  try {
    signal.throwIfAborted();
    const headers: Record<string, string> = {
      host: new URL(item.endpoint).host,
      "content-type": "application/json",
      "content-length": String(Buffer.byteLength(body)),
    };
    if (item.protocol === "anthropic") headers["anthropic-version"] = "2023-06-01";
    if (secret) {
      if (!secret.length || secret.length > 2048 || secret.some((v) => v < 33 || v > 126)) denied();
      const key = secret.toString("ascii");
      if (item.protocol === "anthropic") headers["x-api-key"] = key;
      else if (item.protocol === "gemini") headers["x-goog-api-key"] = key;
      else headers.authorization = `Bearer ${key}`;
    }
    return new Promise<IncomingMessage>((resolve, reject) => {
      const send = url.protocol === "https:" ? https : http;
      const req = send(
        url,
        {
          method: "POST",
          headers,
          agent: false,
          signal,
          rejectUnauthorized: true,
          ...(item.local ? {} : { servername: host }),
        },
        (response) => {
          if (response.statusCode && response.statusCode >= 300 && response.statusCode < 400) {
            response.destroy();
            reject(new Error("Provider redirect blocked"));
          } else resolve(response);
        },
      );
      req.once("error", () => reject(new Error("Provider unavailable")));
      req.end(body);
    });
  } finally {
    secret?.fill(0);
  }
}
