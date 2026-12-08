import { validateFilters } from "./filters.js";
import { silentLogger } from "./logger.js";
import { ledgerFromCursor, toIndexedEvent } from "./normalize.js";
import type { EventsRequest, RpcSource } from "./rpc.js";
import type { Checkpoint, EventFilterSpec, EventStore, Logger } from "./types.js";

export interface IndexerOptions {
  source: RpcSource;
  store: EventStore;
  filters: EventFilterSpec[];
  /** Name of this stream; lets several indexers share one store. Default `"default"`. */
  stream?: string;
  /**
   * First ledger to index on a fresh stream. Defaults to the oldest ledger the
   * RPC still has. Values older than the RPC retention window are clamped and
   * recorded as a gap.
   */
  startLedger?: number;
  /** Events requested per RPC call (RPC max is 10000). Default 200. */
  pageSize?: number;
  /** Delay between polls once caught up. Default 5000 ms. */
  pollIntervalMs?: number;
  /** Safety cap on pages fetched in one `runOnce`. Default 1000. */
  maxPagesPerRun?: number;
  /** Retries for each RPC call before giving up. Default 5. */
  maxRetries?: number;
  /** First retry delay; doubles each attempt up to `maxBackoffMs`. Default 500 ms. */
  retryBaseMs?: number;
  maxBackoffMs?: number;
  logger?: Logger;
  /** Override for tests. */
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
}

export interface RunResult {
  /** Newly stored events (duplicates are not counted). */
  inserted: number;
  pages: number;
  /** Highest ledger scanned so far. */
  ledger: number;
  /** True if the run ended because the RPC had no more events right now. */
  caughtUp: boolean;
}

function defaultSleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(done, ms);
    function done(): void {
      signal.removeEventListener("abort", done);
      clearTimeout(timer);
      resolve();
    }
    signal.addEventListener("abort", done, { once: true });
  });
}

/**
 * Pulls events from Stellar RPC into an {@link EventStore}, resuming from a
 * persisted checkpoint and recording a gap whenever the RPC retention window has
 * moved past the last indexed ledger.
 */
export class Indexer {
  private readonly source: RpcSource;
  private readonly store: EventStore;
  private readonly filters: EventFilterSpec[];
  private readonly stream: string;
  private readonly startLedger: number | undefined;
  private readonly pageSize: number;
  private readonly pollIntervalMs: number;
  private readonly maxPagesPerRun: number;
  private readonly maxRetries: number;
  private readonly retryBaseMs: number;
  private readonly maxBackoffMs: number;
  private readonly log: Logger;
  private readonly sleep: (ms: number, signal: AbortSignal) => Promise<void>;
  private abort = new AbortController();
  private running = false;

  constructor(options: IndexerOptions) {
    validateFilters(options.filters);
    this.source = options.source;
    this.store = options.store;
    this.filters = options.filters;
    this.stream = options.stream ?? "default";
    this.startLedger = options.startLedger;
    this.pageSize = options.pageSize ?? 200;
    this.pollIntervalMs = options.pollIntervalMs ?? 5000;
    this.maxPagesPerRun = options.maxPagesPerRun ?? 1000;
    this.maxRetries = options.maxRetries ?? 5;
    this.retryBaseMs = options.retryBaseMs ?? 500;
    this.maxBackoffMs = options.maxBackoffMs ?? 30_000;
    this.log = options.logger ?? silentLogger;
    this.sleep = options.sleep ?? defaultSleep;
    if (!Number.isInteger(this.pageSize) || this.pageSize < 1 || this.pageSize > 10_000) {
      throw new Error("pageSize must be an integer between 1 and 10000");
    }
  }

  /** Fetch and store events until the RPC has nothing more to give right now. */
  async runOnce(): Promise<RunResult> {
    const health = await this.withRetry("getHealth", () => this.source.getHealth());
    let checkpoint = await this.store.getCheckpoint(this.stream);
    let request: EventsRequest;

    if (checkpoint && checkpoint.ledger + 1 < health.oldestLedger) {
      const gap = { fromLedger: checkpoint.ledger + 1, toLedger: health.oldestLedger - 1 };
      this.log.warn("RPC retention moved past last indexed ledger; events were missed", {
        stream: this.stream,
        ...gap,
      });
      await this.store.recordGap({ stream: this.stream, ...gap });
      await this.store.clearCheckpoint(this.stream);
      checkpoint = null;
    }

    if (checkpoint) {
      request = { filters: this.filters, limit: this.pageSize, cursor: checkpoint.cursor };
    } else {
      const wanted = this.startLedger ?? health.oldestLedger;
      const start = Math.max(wanted, health.oldestLedger);
      if (this.startLedger !== undefined && wanted < health.oldestLedger) {
        const gap = { fromLedger: wanted, toLedger: health.oldestLedger - 1 };
        this.log.warn("Requested start ledger is older than RPC retention; clamping", {
          stream: this.stream,
          requested: wanted,
          oldestLedger: health.oldestLedger,
        });
        await this.store.recordGap({ stream: this.stream, ...gap });
      }
      if (start > health.latestLedger) {
        return { inserted: 0, pages: 0, ledger: health.latestLedger, caughtUp: true };
      }
      request = { filters: this.filters, limit: this.pageSize, startLedger: start };
    }

    let inserted = 0;
    let pages = 0;
    let ledger = checkpoint?.ledger ?? start0(request);
    let caughtUp = false;

    while (!this.abort.signal.aborted && pages < this.maxPagesPerRun) {
      const req = request;
      const res = await this.withRetry("getEvents", () => this.source.getEvents(req));
      const rows = res.events.map(toIndexedEvent);

      ledger = Math.max(ledger, ledgerFromCursor(res.cursor) ?? 0, ...rows.map((r) => r.ledger));
      const next: Checkpoint = { stream: this.stream, cursor: res.cursor, ledger };
      inserted += await this.store.commit({ events: rows, checkpoint: next });
      pages++;
      this.log.debug("page stored", { stream: this.stream, events: rows.length, ledger });

      request = { filters: this.filters, limit: this.pageSize, cursor: res.cursor };
      if (res.events.length < this.pageSize) {
        caughtUp = true;
        break;
      }
    }

    return { inserted, pages, ledger, caughtUp };
  }

  /** Run until {@link stop} is called, polling for new events. */
  async start(): Promise<void> {
    if (this.running) throw new Error("Indexer is already running");
    this.running = true;
    this.abort = new AbortController();
    const { signal } = this.abort;
    this.log.info("indexer started", { stream: this.stream });
    try {
      while (!signal.aborted) {
        let waitMs = this.pollIntervalMs;
        try {
          const result = await this.runOnce();
          if (result.inserted > 0) {
            this.log.info("indexed events", {
              stream: this.stream,
              inserted: result.inserted,
              ledger: result.ledger,
            });
          }
          if (!result.caughtUp) waitMs = 0;
        } catch (err) {
          this.log.error("indexing run failed; will retry", {
            stream: this.stream,
            error: err instanceof Error ? err.message : String(err),
          });
          waitMs = Math.max(this.pollIntervalMs, this.maxBackoffMs);
        }
        if (waitMs > 0) await this.sleep(waitMs, signal);
      }
    } finally {
      this.running = false;
      this.log.info("indexer stopped", { stream: this.stream });
    }
  }

  /** Ask a running indexer to finish its current page and exit `start()`. */
  stop(): void {
    this.abort.abort();
  }

  private async withRetry<T>(label: string, fn: () => Promise<T>): Promise<T> {
    let attempt = 0;
    for (;;) {
      try {
        return await fn();
      } catch (err) {
        attempt++;
        if (attempt > this.maxRetries || this.abort.signal.aborted) throw err;
        const delay = Math.min(this.retryBaseMs * 2 ** (attempt - 1), this.maxBackoffMs);
        this.log.warn("RPC call failed; retrying", {
          call: label,
          attempt,
          delayMs: delay,
          error: err instanceof Error ? err.message : String(err),
        });
        await this.sleep(delay, this.abort.signal);
      }
    }
  }
}

function start0(request: EventsRequest): number {
  return "startLedger" in request ? request.startLedger - 1 : 0;
}
