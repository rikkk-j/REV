import { decodeScVal } from "./decode.js";
import type { RpcEvent } from "./rpc.js";
import type { IndexedEvent } from "./types.js";

/** Convert an RPC event into the shape that is persisted and served. */
export function toIndexedEvent(event: RpcEvent): IndexedEvent {
  return {
    id: event.id,
    type: event.type,
    ledger: event.ledger,
    ledgerClosedAt: event.ledgerClosedAt,
    txHash: event.txHash,
    transactionIndex: event.transactionIndex,
    operationIndex: event.operationIndex,
    contractId: event.contractId ?? null,
    topics: event.topic.map((t) => t.toXDR("base64")),
    value: event.value.toXDR("base64"),
    decodedTopics: event.topic.map(decodeScVal),
    decodedValue: decodeScVal(event.value),
  };
}

/**
 * Extract the ledger sequence from an RPC event id or cursor.
 *
 * Both use the format `<toid>-<eventIndex>` where the 64-bit TOID encodes the
 * ledger sequence in its upper 32 bits. Returns null if the string does not
 * look like one.
 */
export function ledgerFromCursor(cursor: string): number | null {
  const match = /^(\d{1,19})-\d+$/.exec(cursor);
  if (!match?.[1]) return null;
  const ledger = Number(BigInt(match[1]) >> 32n);
  return Number.isSafeInteger(ledger) ? ledger : null;
}
