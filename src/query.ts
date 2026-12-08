import type { EventQuery } from "./types.js";

export const DEFAULT_LIMIT = 100;
export const MAX_LIMIT = 1000;

/** Clamp a requested page size into the allowed range. */
export function effectiveLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isFinite(limit)) return DEFAULT_LIMIT;
  return Math.min(Math.max(Math.trunc(limit), 1), MAX_LIMIT);
}

/** Pure predicate shared by stores that filter in memory. */
export function matchesQuery(
  event: {
    id: string;
    contractId: string | null;
    type: string;
    ledger: number;
    decodedTopics: unknown[];
  },
  q: EventQuery,
): boolean {
  if (q.contractId !== undefined && event.contractId !== q.contractId) return false;
  if (q.type !== undefined && event.type !== q.type) return false;
  if (q.fromLedger !== undefined && event.ledger < q.fromLedger) return false;
  if (q.toLedger !== undefined && event.ledger > q.toLedger) return false;
  if (q.topic0 !== undefined && event.decodedTopics[0] !== q.topic0) return false;
  if (q.after !== undefined && event.id <= q.after) return false;
  return true;
}
