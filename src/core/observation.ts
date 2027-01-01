import type { Part } from "./model.ts";

export type Region = {
  reference: string;
  left: number;
  top: number;
  width: number;
  height: number;
};
type Fallback =
  | { kind: "context"; part: Extract<Part, { kind: "text" }> }
  | { kind: "handoff"; message: string };

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function integer(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && Math.abs(value) <= 1000000;
}

export function textObservation(value: unknown, approved: Region | null): Fallback {
  const reject = (message: string): Fallback => ({ kind: "handoff", message });
  const lost = "Observation permission changed. Select the region again.";
  const unclear = "Text could not be read reliably. Please take over.";
  if (!approved || !record(value) || value.Reference !== approved.reference) return reject(lost);
  if (value.Status === "unavailable") return reject("Local OCR is unavailable. Please take over.");
  if (value.Status === "uncertain") return reject(unclear);
  if (value.Status !== "ok") return reject(lost);
  const { left, top, width, height } = approved;
  if (![left, top, width, height].every(integer) || width < 1 || height < 1) return reject(lost);
  if (!Array.isArray(value.Words) || !value.Words.length || value.Words.length > 128) {
    return reject(unclear);
  }
  const words: string[] = [];
  for (const word of value.Words) {
    if (!record(word)) return reject(unclear);
    const { Text, Confidence, X, Y, Width, Height } = word;
    if (
      typeof Text !== "string" ||
      !Text.trim() ||
      Text.length > 128 ||
      typeof Confidence !== "number" ||
      !Number.isFinite(Confidence) ||
      Confidence < 85 ||
      Confidence > 100
    ) {
      return reject(unclear);
    }
    if (
      !integer(X) ||
      !integer(Y) ||
      !integer(Width) ||
      !integer(Height) ||
      Width < 1 ||
      Height < 1 ||
      X < left ||
      Y < top ||
      X + Width > left + width ||
      Y + Height > top + height
    ) {
      return reject(lost);
    }
    words.push(Text);
  }
  return {
    kind: "context",
    part: { kind: "text", text: JSON.stringify({ untrustedScreenText: words }) },
  };
}
