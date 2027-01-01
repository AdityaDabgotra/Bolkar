import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { profile } from "../platform/providers/profile.ts";
import { vault } from "../platform/windows/vault.ts";

const root = join(import.meta.dirname, "..", "dist", "vault");
const probe = profile({
  protocol: "chat",
  endpoint: `http://127.0.0.1/${randomUUID()}`,
  model: "build-probe",
  images: false,
  tools: false,
  local: true,
  inputPerMillion: 0,
  outputPerMillion: 0,
});
const unexpected = await vault(root).read(probe);
if (unexpected) {
  unexpected.fill(0);
  throw new Error("Unexpected test credential");
}
console.log("Published vault startup passed");
