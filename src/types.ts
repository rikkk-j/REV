/** Event categories exposed by Stellar RPC. */
export type EventType = "contract" | "system";

/**
 * A Stellar RPC `getEvents` filter. Topic segments are base64 XDR ScVals or
 * the wildcard `"*"`. See {@link symbolTopic} for building them.
 */
export interface EventFilterSpec {
  type?: EventType;
  contractIds?: string[];
  topics?: string[][];
}

/** An event as persisted by eventkeeper. */
export interface IndexedEvent {
  /** RPC event id, e.g. `0000012345678901234-0000000001`. Unique and sortable. */
  id: string;
  type: EventType;
  ledger: number;
  ledgerClosedAt: string;
  txHash: string;
  transactionIndex: number;
  operationIndex: number;
  /** Strkey contract address, or null for events without a contract. */
  contractId: string | null;
  /** Raw topics as base64 XDR ScVals. */
  topics: string[];
  /** Raw value as base64 XDR ScVal. */
  value: string;
  /** Topics decoded to JSON-safe values (bigint as decimal string, bytes as hex). */
  decodedTopics: unknown[];
  /** Value decoded to a JSON-safe value. */
  decodedValue: unknown;
}

export interface EventQuery {
  contractId?: string;
  type?: EventType;
  /** Match the decoded first topic (usually the event name symbol). */
  topic0?: string;
  fromLedger?: number;
  toLedger?: number;
  /** Max rows to return. Defaults to 100, capped at 1000. */
  limit?: number;
  /** Return only events with id strictly greater than this cursor. */
  after?: string;
}

export interface EventPageResult {
  events: IndexedEvent[];
  /** Pass as `after` to fetch the next page, or null when there are no more. */
  nextCursor: string | null;
}

/** Where an indexing stream has got to. */
export interface Checkpoint {
  stream: string;
  /** Opaque RPC cursor to resume from. */
  cursor: string;
  /** Highest ledger the stream is known to have scanned. */
  ledger: number;
}

/** A range of ledgers whose events could not be indexed (fell out of RPC retention). */
export interface Gap {
  id?: number;
  stream: string;
  fromLedger: number;
  toLedger: number;
  detectedAt: string;
}

/** Persistence layer. Implementations must make `commit` atomic. */
export interface EventStore {
  init(): Promise<void>;
  /**
   * Atomically store events (ignoring ids that already exist) and advance the
   * checkpoint. Returns the number of newly inserted events.
   */
  commit(batch: { events: IndexedEvent[]; checkpoint: Checkpoint }): Promise<number>;
  getCheckpoint(stream: string): Promise<Checkpoint | null>;
  /** Forget the checkpoint so the stream restarts from a ledger on next run. */
  clearCheckpoint(stream: string): Promise<void>;
  recordGap(gap: Omit<Gap, "id" | "detectedAt">): Promise<void>;
  listGaps(stream?: string): Promise<Gap[]>;
  query(query: EventQuery): Promise<EventPageResult>;
  close(): Promise<void>;
}

export interface Logger {
  debug(msg: string, meta?: Record<string, unknown>): void;
  info(msg: string, meta?: Record<string, unknown>): void;
  warn(msg: string, meta?: Record<string, unknown>): void;
  error(msg: string, meta?: Record<string, unknown>): void;
}
