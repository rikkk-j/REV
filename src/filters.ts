import { nativeToScVal } from "@stellar/stellar-sdk";
import type { EventFilterSpec, EventType } from "./types.js";

/**
 * Limits documented for Stellar RPC `getEvents`
 * (https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getEvents).
 * The docs state no cap on the number of topic filters per filter.
 */
export const RPC_LIMITS = {
  maxFilters: 5,
  maxContractIdsPerFilter: 5,
  maxSegmentsPerTopic: 4,
  maxPageSize: 10_000,
} as const;

const EVENT_TYPES: readonly EventType[] = ["contract", "system"];

export function isEventType(value: string): value is EventType {
  return (EVENT_TYPES as readonly string[]).includes(value);
}

/** Encode a symbol (e.g. `"transfer"`) as a base64 XDR topic segment. */
export function symbolTopic(name: string): string {
  return nativeToScVal(name, { type: "symbol" }).toXDR("base64");
}

/**
 * Parse a human topic spec such as `"transfer,*,*"` into RPC topic segments.
 * Each non-wildcard segment is treated as a Soroban symbol.
 */
export function parseTopicSpec(spec: string): string[] {
  const parts = spec.split(",").map((p) => p.trim());
  if (parts.length === 0 || parts.some((p) => p === "")) {
    throw new Error(`Invalid topic spec "${spec}": segments must be non-empty`);
  }
  return parts.map((p) => (p === "*" ? "*" : symbolTopic(p)));
}

/** Throws if the filters would be rejected by Stellar RPC. */
export function validateFilters(filters: EventFilterSpec[]): void {
  if (filters.length === 0) {
    throw new Error("At least one event filter is required");
  }
  if (filters.length > RPC_LIMITS.maxFilters) {
    throw new Error(`Stellar RPC allows at most ${RPC_LIMITS.maxFilters} filters per request`);
  }
  for (const f of filters) {
    if (f.type !== undefined && !isEventType(f.type)) {
      throw new Error(`Unknown event type "${f.type}"`);
    }
    if ((f.contractIds?.length ?? 0) > RPC_LIMITS.maxContractIdsPerFilter) {
      throw new Error(
        `Stellar RPC allows at most ${RPC_LIMITS.maxContractIdsPerFilter} contract ids per filter`,
      );
    }
    for (const t of f.topics ?? []) {
      if (t.length === 0 || t.length > RPC_LIMITS.maxSegmentsPerTopic) {
        throw new Error(
          `Each topic filter needs 1-${RPC_LIMITS.maxSegmentsPerTopic} segments, got ${t.length}`,
        );
      }
    }
  }
}
