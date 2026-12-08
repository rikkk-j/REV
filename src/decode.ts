import { scValToNative, xdr } from "@stellar/stellar-sdk";

/**
 * Convert any value produced by `scValToNative` into something `JSON.stringify`
 * can handle losslessly: bigint becomes a decimal string, bytes become hex,
 * Maps become objects (or arrays of pairs when keys are not strings).
 */
export function toJsonSafe(value: unknown): unknown {
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Uint8Array) return Buffer.from(value).toString("hex");
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Map) {
    const entries = [...value.entries()];
    if (entries.every(([k]) => typeof k === "string")) {
      return Object.fromEntries(entries.map(([k, v]) => [k as string, toJsonSafe(v)]));
    }
    return entries.map(([k, v]) => [toJsonSafe(k), toJsonSafe(v)]);
  }
  if (Array.isArray(value)) return value.map(toJsonSafe);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toJsonSafe(v)]));
  }
  return value;
}

/** Decode a ScVal to a JSON-safe value. Returns null if the ScVal cannot be decoded. */
export function decodeScVal(scVal: xdr.ScVal): unknown {
  try {
    return toJsonSafe(scValToNative(scVal)) ?? null;
  } catch {
    return null;
  }
}

/** Decode a base64 XDR ScVal string. Returns null on malformed input. */
export function decodeScValBase64(base64: string): unknown {
  try {
    return decodeScVal(xdr.ScVal.fromXDR(base64, "base64"));
  } catch {
    return null;
  }
}
