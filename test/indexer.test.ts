import { beforeEach, describe, expect, it } from "vitest";
import { Indexer, type IndexerOptions } from "../src/indexer.js";
import { MemoryStore } from "../src/store/memory.js";
import { contractAddress, FakeRpc, instantSleep, makeRpcEvent } from "./helpers.js";

const FILTERS = [{ type: "contract" as const, contractIds: [contractAddress(1)] }];

describe("Indexer", () => {
  let rpc: FakeRpc;
  let store: MemoryStore;
  let delays: number[];

  const create = (overrides: Partial<IndexerOptions> = {}): Indexer =>
    new Indexer({
      source: rpc,
      store,
      filters: FILTERS,
      pageSize: 2,
      sleep: instantSleep(delays),
      ...overrides,
    });

  beforeEach(async () => {
    rpc = new FakeRpc();
    store = new MemoryStore();
    await store.init();
    delays = [];
  });

  describe("construction", () => {
    it("rejects invalid filters", () => {
      expect(() => create({ filters: [] })).toThrow(/At least one/);
    });

    it("rejects a bad page size", () => {
      expect(() => create({ pageSize: 0 })).toThrow(/pageSize/);
      expect(() => create({ pageSize: 10_001 })).toThrow(/pageSize/);
    });
  });

  describe("runOnce", () => {
    it("backfills across several pages and ends caught up", async () => {
      rpc.add(...[10, 11, 12, 13, 14].map((ledger) => makeRpcEvent({ ledger })));
      const result = await create().runOnce();

      expect(result.inserted).toBe(5);
      expect(result.pages).toBe(3);
      expect(result.caughtUp).toBe(true);
      expect(result.ledger).toBeGreaterThanOrEqual(14);
      expect((await store.query({})).events).toHaveLength(5);
    });

    it("starts at the oldest ledger the RPC has by default", async () => {
      rpc.oldestLedger = 10;
      rpc.add(makeRpcEvent({ ledger: 10 }));
      await create().runOnce();
      expect(rpc.requests[0]).toMatchObject({ startLedger: 10 });
    });

    it("sends the configured filters and page size to the RPC", async () => {
      rpc.add(makeRpcEvent({ ledger: 5 }));
      await create({ pageSize: 7 }).runOnce();
      expect(rpc.requests[0]).toMatchObject({ filters: FILTERS, limit: 7 });
    });

    it("ignores events from contracts that were not requested", async () => {
      rpc.add(makeRpcEvent({ ledger: 5, contract: 1 }), makeRpcEvent({ ledger: 6, contract: 2 }));
      await create().runOnce();
      const { events } = await store.query({});
      expect(events.map((e) => e.contractId)).toEqual([contractAddress(1)]);
    });

    it("is idempotent when run again with nothing new", async () => {
      rpc.add(makeRpcEvent({ ledger: 10 }), makeRpcEvent({ ledger: 11 }));
      const indexer = create();
      await indexer.runOnce();
      const second = await indexer.runOnce();
      expect(second.inserted).toBe(0);
      expect((await store.query({})).events).toHaveLength(2);
    });

    it("resumes from the checkpoint with a cursor, not a start ledger", async () => {
      rpc.add(makeRpcEvent({ ledger: 10 }));
      await create().runOnce();

      rpc.add(makeRpcEvent({ ledger: 20 }));
      const result = await create().runOnce(); // fresh instance, same store

      expect(result.inserted).toBe(1);
      expect(rpc.requests.at(-1)).toHaveProperty("cursor");
      expect(rpc.requests.slice(1).some((r) => "startLedger" in r)).toBe(false);
      expect((await store.query({})).events).toHaveLength(2);
    });

    it("keeps separate checkpoints per stream", async () => {
      rpc.add(makeRpcEvent({ ledger: 10 }));
      await create({ stream: "a" }).runOnce();
      await create({ stream: "b" }).runOnce();
      expect(await store.getCheckpoint("a")).not.toBeNull();
      expect(await store.getCheckpoint("b")).not.toBeNull();
    });

    it("does nothing when the start ledger is ahead of the chain", async () => {
      rpc.latestLedger = 100;
      const result = await create({ startLedger: 500 }).runOnce();
      expect(result).toMatchObject({ inserted: 0, pages: 0, caughtUp: true });
      expect(rpc.calls.getEvents).toBe(0);
    });

    it("stops after maxPagesPerRun and reports not caught up", async () => {
      rpc.add(...[1, 2, 3, 4, 5, 6].map((ledger) => makeRpcEvent({ ledger })));
      const result = await create({ maxPagesPerRun: 1 }).runOnce();
      expect(result.pages).toBe(1);
      expect(result.caughtUp).toBe(false);
      expect(result.inserted).toBe(2);
    });
  });

  describe("gap detection", () => {
    it("records a gap and restarts when retention moved past the checkpoint", async () => {
      rpc.add(makeRpcEvent({ ledger: 10 }), makeRpcEvent({ ledger: 11 }));
      await create().runOnce();
      const before = await store.getCheckpoint("default");

      // Indexer was offline; the RPC pruned everything before ledger 500.
      rpc.oldestLedger = 500;
      rpc.latestLedger = 600;
      rpc.add(makeRpcEvent({ ledger: 550 }));
      const result = await create().runOnce();

      const gaps = await store.listGaps("default");
      expect(gaps).toHaveLength(1);
      expect(gaps[0]).toMatchObject({ fromLedger: (before?.ledger ?? 0) + 1, toLedger: 499 });
      expect(result.inserted).toBe(1);
      expect(rpc.requests.at(-1)).toMatchObject({ startLedger: 500 });
    });

    it("does not report a gap when the checkpoint is within retention", async () => {
      rpc.add(makeRpcEvent({ ledger: 10 }));
      await create().runOnce();
      rpc.oldestLedger = 5;
      await create().runOnce();
      expect(await store.listGaps()).toHaveLength(0);
    });

    it("treats the cursor of an empty page as scan progress, so quiet contracts raise no gap", async () => {
      rpc.latestLedger = 100;
      await create().runOnce(); // no events; the RPC cursor points at ledger 100
      expect((await store.getCheckpoint("default"))?.ledger).toBe(100);

      rpc.oldestLedger = 90;
      rpc.latestLedger = 120;
      await create().runOnce();
      expect(await store.listGaps()).toHaveLength(0);
    });

    it("clamps an explicit start ledger older than retention and records the gap", async () => {
      rpc.oldestLedger = 100;
      rpc.latestLedger = 200;
      rpc.add(makeRpcEvent({ ledger: 150 }));
      await create({ startLedger: 40 }).runOnce();

      expect(rpc.requests[0]).toMatchObject({ startLedger: 100 });
      expect(await store.listGaps()).toMatchObject([{ fromLedger: 40, toLedger: 99 }]);
    });

    it("does not record a gap when no explicit start ledger was requested", async () => {
      rpc.oldestLedger = 100;
      rpc.latestLedger = 200;
      await create().runOnce();
      expect(await store.listGaps()).toHaveLength(0);
    });
  });

  describe("retries", () => {
    it("retries transient failures with exponential backoff", async () => {
      rpc.add(makeRpcEvent({ ledger: 10 }));
      rpc.failNext(3);
      const result = await create({ retryBaseMs: 100 }).runOnce();
      expect(result.inserted).toBe(1);
      expect(delays).toEqual([100, 200, 400]);
    });

    it("caps the backoff delay", async () => {
      rpc.add(makeRpcEvent({ ledger: 10 }));
      rpc.failNext(4);
      await create({ retryBaseMs: 100, maxBackoffMs: 250 }).runOnce();
      expect(delays).toEqual([100, 200, 250, 250]);
    });

    it("throws after exhausting retries", async () => {
      rpc.failNext(100);
      await expect(create({ maxRetries: 2 }).runOnce()).rejects.toThrow(/simulated RPC failure/);
    });

    it("does not advance the checkpoint when a page fails", async () => {
      rpc.add(makeRpcEvent({ ledger: 10 }));
      rpc.failNext(100);
      await create({ maxRetries: 0 })
        .runOnce()
        .catch(() => undefined);
      expect(await store.getCheckpoint("default")).toBeNull();
    });
  });

  describe("start / stop", () => {
    it("polls until stopped and picks up new events", async () => {
      rpc.add(makeRpcEvent({ ledger: 10 }));
      let polls = 0;
      const sleep = async (): Promise<void> => {
        polls++;
        if (polls === 1) rpc.add(makeRpcEvent({ ledger: 20 }));
        if (polls === 2) indexer.stop();
      };
      const indexer = create({ sleep });
      await indexer.start();

      expect(polls).toBe(2);
      expect((await store.query({})).events.map((e) => e.ledger)).toEqual([10, 20]);
    });

    it("survives a failing run and keeps going", async () => {
      rpc.add(makeRpcEvent({ ledger: 10 }));
      let sleeps = 0;
      const sleep = async (): Promise<void> => {
        sleeps++;
        if (sleeps >= 2) indexer.stop();
      };
      rpc.failNext(100); // every call fails for the first run
      const indexer = create({ sleep, maxRetries: 0 });
      const started = indexer.start();
      // after the first failed run, let calls succeed again
      await Promise.resolve();
      rpc.failNext(0);
      await started;
      expect(sleeps).toBeGreaterThanOrEqual(2);
    });

    it("refuses to start twice", async () => {
      const sleep = async (): Promise<void> => {
        await expect(indexer.start()).rejects.toThrow(/already running/);
        indexer.stop();
      };
      const indexer = create({ sleep });
      await indexer.start();
    });
  });
});
