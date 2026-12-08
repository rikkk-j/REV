import { rpc, type xdr } from "@stellar/stellar-sdk";
import type { EventFilterSpec, EventType } from "./types.js";

/** An event as returned by an RPC source, before normalisation. */
export interface RpcEvent {
  id: string;
  type: EventType;
  ledger: number;
  ledgerClosedAt: string;
  txHash: string;
  transactionIndex: number;
  operationIndex: number;
  contractId?: string;
  topic: xdr.ScVal[];
  value: xdr.ScVal;
}

export type EventsRequest = {
  filters: EventFilterSpec[];
  limit: number;
} & ({ startLedger: number; endLedger?: number } | { cursor: string });

export interface EventsResponse {
  events: RpcEvent[];
  /** Cursor to continue from. Also returned when `events` is empty. */
  cursor: string;
  latestLedger: number;
  oldestLedger: number;
}

export interface RpcHealth {
  latestLedger: number;
  oldestLedger: number;
}

/**
 * The slice of Stellar RPC that the indexer needs. Implement this to plug in a
 * different transport, a mock, or a fallback provider.
 */
export interface RpcSource {
  getHealth(): Promise<RpcHealth>;
  getEvents(request: EventsRequest): Promise<EventsResponse>;
}

export interface RpcSourceOptions {
  /** Allow plain http. Defaults to true only for localhost / 127.0.0.1. */
  allowHttp?: boolean;
  /** Extra headers, e.g. an API key required by a hosted RPC provider. */
  headers?: Record<string, string>;
  /** Request timeout in milliseconds. */
  timeoutMs?: number;
}

function isLocalUrl(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
  } catch {
    return false;
  }
}

/** Create an {@link RpcSource} backed by `@stellar/stellar-sdk`'s `rpc.Server`. */
export function createRpcSource(url: string, options: RpcSourceOptions = {}): RpcSource {
  const server = new rpc.Server(url, {
    allowHttp: options.allowHttp ?? isLocalUrl(url),
    ...(options.headers ? { headers: options.headers } : {}),
    ...(options.timeoutMs ? { timeout: options.timeoutMs } : {}),
  });

  return {
    async getHealth() {
      const h = await server.getHealth();
      return { latestLedger: h.latestLedger, oldestLedger: h.oldestLedger };
    },

    async getEvents(request) {
      const base = { filters: request.filters, limit: request.limit };
      const sdkRequest =
        "cursor" in request
          ? { ...base, cursor: request.cursor }
          : {
              ...base,
              startLedger: request.startLedger,
              ...(request.endLedger !== undefined ? { endLedger: request.endLedger } : {}),
            };
      const res = await server.getEvents(sdkRequest);
      return {
        events: res.events.map((e) => ({
          id: e.id,
          type: e.type,
          ledger: e.ledger,
          ledgerClosedAt: e.ledgerClosedAt,
          txHash: e.txHash,
          transactionIndex: e.transactionIndex,
          operationIndex: e.operationIndex,
          ...(e.contractId ? { contractId: e.contractId.contractId() } : {}),
          topic: e.topic,
          value: e.value,
        })),
        cursor: res.cursor,
        latestLedger: res.latestLedger,
        oldestLedger: res.oldestLedger,
      };
    },
  };
}
