import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MemoryStore } from "../src/store/memory.js";
import { SqliteStore } from "../src/store/sqlite.js";
import type { Checkpoint, EventStore } from "../src/types.js";
import { contractAddress, makeIndexedEvent } from "./helpers.js";

const cp = (ledger: number, cursor = `cursor-${ledger}`): Checkpoint => ({
  stream: "s1",
  cursor,
  ledger,
});

describe.each<[string, () => EventStore]>([
  ["MemoryStore", () => new MemoryStore()],
  ["SqliteStore(:memory:)", () => new SqliteStore(":memory:")],
])("%s", (_name, create) => {
  let store: EventStore;

  beforeEach(async () => {
    store = create();
    await store.init();
  });
  afterEach(async () => {
    await store.close();
  });

  it("inserts events and reports how many were new", async () => {
    const events = [makeIndexedEvent({ ledger: 10 }), makeIndexedEvent({ ledger: 11 })];
    expect(await store.commit({ events, checkpoint: cp(11) })).toBe(2);
    expect((await store.query({})).events).toHaveLength(2);
  });

  it("is idempotent: re-committing the same ids inserts nothing", async () => {
    const events = [makeIndexedEvent({ ledger: 10 })];
    await store.commit({ events, checkpoint: cp(10) });
    expect(await store.commit({ events, checkpoint: cp(10) })).toBe(0);
    expect((await store.query({})).events).toHaveLength(1);
  });

  it("round-trips every field", async () => {
    const event = makeIndexedEvent({ ledger: 77, contract: 4, name: "burn", value: 9n });
    await store.commit({ events: [event], checkpoint: cp(77) });
    const { events } = await store.query({});
    expect(events[0]).toEqual(event);
  });

  it("stores and updates checkpoints per stream", async () => {
    expect(await store.getCheckpoint("s1")).toBeNull();
    await store.commit({ events: [], checkpoint: cp(5) });
    await store.commit({ events: [], checkpoint: cp(9) });
    await store.commit({ events: [], checkpoint: { stream: "s2", cursor: "x", ledger: 1 } });
    expect(await store.getCheckpoint("s1")).toEqual(cp(9));
    expect((await store.getCheckpoint("s2"))?.ledger).toBe(1);
  });

  it("clears a checkpoint", async () => {
    await store.commit({ events: [], checkpoint: cp(5) });
    await store.clearCheckpoint("s1");
    expect(await store.getCheckpoint("s1")).toBeNull();
  });

  it("returns events ordered by id", async () => {
    const a = makeIndexedEvent({ ledger: 30 });
    const b = makeIndexedEvent({ ledger: 10 });
    const c = makeIndexedEvent({ ledger: 20 });
    await store.commit({ events: [a, b, c], checkpoint: cp(30) });
    expect((await store.query({})).events.map((e) => e.ledger)).toEqual([10, 20, 30]);
  });

  describe("query filters", () => {
    beforeEach(async () => {
      await store.commit({
        events: [
          makeIndexedEvent({ ledger: 10, contract: 1, name: "transfer" }),
          makeIndexedEvent({ ledger: 20, contract: 1, name: "mint" }),
          makeIndexedEvent({ ledger: 30, contract: 2, name: "transfer" }),
          makeIndexedEvent({ ledger: 40, contract: 2, name: "burn" }),
        ],
        checkpoint: cp(40),
      });
    });

    it("by contract", async () => {
      const res = await store.query({ contractId: contractAddress(2) });
      expect(res.events.map((e) => e.ledger)).toEqual([30, 40]);
    });

    it("by decoded first topic", async () => {
      const res = await store.query({ topic0: "transfer" });
      expect(res.events.map((e) => e.ledger)).toEqual([10, 30]);
    });

    it("by ledger range (inclusive)", async () => {
      const res = await store.query({ fromLedger: 20, toLedger: 30 });
      expect(res.events.map((e) => e.ledger)).toEqual([20, 30]);
    });

    it("by event type", async () => {
      expect((await store.query({ type: "contract" })).events).toHaveLength(4);
      expect((await store.query({ type: "system" })).events).toHaveLength(0);
    });

    it("combines filters", async () => {
      const res = await store.query({ contractId: contractAddress(1), topic0: "transfer" });
      expect(res.events.map((e) => e.ledger)).toEqual([10]);
    });
  });

  describe("pagination", () => {
    beforeEach(async () => {
      const events = Array.from({ length: 5 }, (_, i) => makeIndexedEvent({ ledger: 100 + i }));
      await store.commit({ events, checkpoint: cp(104) });
    });

    it("walks all pages using nextCursor without gaps or repeats", async () => {
      const seen: number[] = [];
      let after: string | undefined;
      for (let guard = 0; guard < 10; guard++) {
        const page = await store.query({ limit: 2, ...(after ? { after } : {}) });
        seen.push(...page.events.map((e) => e.ledger));
        if (!page.nextCursor) break;
        after = page.nextCursor;
      }
      expect(seen).toEqual([100, 101, 102, 103, 104]);
    });

    it("returns a null cursor on the last page", async () => {
      expect((await store.query({ limit: 5 })).nextCursor).toBeNull();
      expect((await store.query({ limit: 4 })).nextCursor).not.toBeNull();
    });

    it("clamps limit into [1, 1000]", async () => {
      expect((await store.query({ limit: 0 })).events).toHaveLength(1);
      expect((await store.query({ limit: 100000 })).events).toHaveLength(5);
    });
  });

  describe("gaps", () => {
    it("records and lists gaps, optionally by stream", async () => {
      await store.recordGap({ stream: "a", fromLedger: 1, toLedger: 9 });
      await store.recordGap({ stream: "b", fromLedger: 20, toLedger: 29 });
      expect(await store.listGaps()).toHaveLength(2);
      const onlyA = await store.listGaps("a");
      expect(onlyA).toHaveLength(1);
      expect(onlyA[0]).toMatchObject({ stream: "a", fromLedger: 1, toLedger: 9 });
      expect(onlyA[0]?.detectedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });
  });
});

describe("SqliteStore specifics", () => {
  it("throws a clear error when used before init()", async () => {
    const store = new SqliteStore(":memory:");
    await expect(store.query({})).rejects.toThrow(/init\(\)/);
  });

  it("rolls back the whole batch, including the checkpoint, if an insert fails", async () => {
    const store = new SqliteStore(":memory:");
    await store.init();
    await store.commit({ events: [], checkpoint: cp(1, "before") });

    const good = makeIndexedEvent({ ledger: 5 });
    const bad = { ...makeIndexedEvent({ ledger: 6 }), txHash: undefined as unknown as string };
    await expect(
      store.commit({ events: [good, bad], checkpoint: cp(6, "after") }),
    ).rejects.toThrow();

    expect((await store.query({})).events).toHaveLength(0);
    expect((await store.getCheckpoint("s1"))?.cursor).toBe("before");
    await store.close();
  });

  describe("on disk", () => {
    let dir: string;
    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), "eventkeeper-"));
    });
    afterEach(() => {
      rmSync(dir, { recursive: true, force: true });
    });

    it("persists events and checkpoints across reopen", async () => {
      const path = join(dir, "test.db");
      const first = new SqliteStore(path);
      await first.init();
      await first.commit({ events: [makeIndexedEvent({ ledger: 12 })], checkpoint: cp(12) });
      await first.close();

      const second = new SqliteStore(path);
      await second.init();
      expect((await second.query({})).events).toHaveLength(1);
      expect((await second.getCheckpoint("s1"))?.ledger).toBe(12);
      await second.close();
    });
  });
});
