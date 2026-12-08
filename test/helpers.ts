import { nativeToScVal, StrKey } from "@stellar/stellar-sdk";
import type { EventsRequest, EventsResponse, RpcEvent, RpcHealth, RpcSource } from "../src/rpc.js";
import { toIndexedEvent } from "../src/normalize.js";
import type { IndexedEvent } from "../src/types.js";

/** Deterministic valid contract address (`C...`) for a small integer. */
export function contractAddress(n: number): string {
  return StrKey.encodeContract(Buffer.alloc(32, n));
}

/** Build an id/cursor in the RPC `<toid>-<index>` format. */
export function eventId(ledger: number, index = 0, txIndex = 1): string {
  const toid = (BigInt(ledger) << 32n) | (BigInt(txIndex) << 12n);
  return `${toid.toString().padStart(19, "0")}-${String(index).padStart(10, "0")}`;
}

export interface MakeEventOptions {
  ledger: number;
  index?: number;
  contract?: number;
  name?: string;
  value?: bigint | number | string;
}

export function makeRpcEvent(o: MakeEventOptions): RpcEvent {
  const index = o.index ?? 0;
  return {
    id: eventId(o.ledger, index),
    type: "contract",
    ledger: o.ledger,
    ledgerClosedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, o.ledger)).toISOString(),
    txHash: o.ledger.toString(16).padStart(64, "0"),
    transactionIndex: 1,
    operationIndex: 0,
    contractId: contractAddress(o.contract ?? 1),
    topic: [nativeToScVal(o.name ?? "transfer", { type: "symbol" })],
    value: nativeToScVal(o.value ?? 1n, { type: typeof o.value === "string" ? "string" : "i128" }),
  };
}

export function makeIndexedEvent(o: MakeEventOptions): IndexedEvent {
  return toIndexedEvent(makeRpcEvent(o));
}

/** In-memory stand-in for Stellar RPC with retention and failure injection. */
export class FakeRpc implements RpcSource {
  events: RpcEvent[] = [];
  oldestLedger = 1;
  latestLedger = 1;
  calls = { getHealth: 0, getEvents: 0 };
  requests: EventsRequest[] = [];
  private failures = 0;

  add(...events: RpcEvent[]): this {
    this.events.push(...events);
    this.events.sort((a, b) => (a.id < b.id ? -1 : 1));
    for (const e of events) this.latestLedger = Math.max(this.latestLedger, e.ledger);
    return this;
  }

  /** Make the next `n` RPC calls throw. */
  failNext(n: number): void {
    this.failures = n;
  }

  private maybeFail(): void {
    if (this.failures > 0) {
      this.failures--;
      throw new Error("simulated RPC failure");
    }
  }

  async getHealth(): Promise<RpcHealth> {
    this.calls.getHealth++;
    this.maybeFail();
    return { latestLedger: this.latestLedger, oldestLedger: this.oldestLedger };
  }

  async getEvents(request: EventsRequest): Promise<EventsResponse> {
    this.calls.getEvents++;
    this.requests.push(request);
    this.maybeFail();

    const contractIds = request.filters.flatMap((f) => f.contractIds ?? []);
    const visible = this.events.filter(
      (e) =>
        e.ledger >= this.oldestLedger &&
        (contractIds.length === 0 || (e.contractId && contractIds.includes(e.contractId))),
    );
    const matching =
      "cursor" in request
        ? visible.filter((e) => e.id > request.cursor)
        : visible.filter((e) => e.ledger >= request.startLedger);

    const page = matching.slice(0, request.limit);
    const last = page[page.length - 1];
    const cursor =
      last?.id ?? `${(BigInt(this.latestLedger) << 32n).toString().padStart(19, "0")}-9999999999`;
    return {
      events: page,
      cursor,
      latestLedger: this.latestLedger,
      oldestLedger: this.oldestLedger,
    };
  }
}

/** Sleep replacement that returns immediately and records requested delays. */
export function instantSleep(delays: number[] = []): (ms: number) => Promise<void> {
  return async (ms) => {
    delays.push(ms);
  };
}
