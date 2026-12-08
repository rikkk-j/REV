import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApiServer, parseEventQuery } from "../src/api.js";
import { MemoryStore } from "../src/store/memory.js";
import { contractAddress, makeIndexedEvent } from "./helpers.js";

describe("parseEventQuery", () => {
  it("maps URL params to a query", () => {
    const q = parseEventQuery(
      new URLSearchParams(
        "contractId=C1&type=contract&topic0=mint&fromLedger=5&toLedger=9&limit=20&after=abc",
      ),
    );
    expect(q).toEqual({
      contractId: "C1",
      type: "contract",
      topic0: "mint",
      fromLedger: 5,
      toLedger: 9,
      limit: 20,
      after: "abc",
    });
  });

  it("returns an empty query for no params", () => {
    expect(parseEventQuery(new URLSearchParams())).toEqual({});
  });

  it("rejects non-integer numbers and bad types", () => {
    expect(() => parseEventQuery(new URLSearchParams("limit=abc"))).toThrow(/limit/);
    expect(() => parseEventQuery(new URLSearchParams("fromLedger=-1"))).toThrow(/fromLedger/);
    expect(() => parseEventQuery(new URLSearchParams("type=weird"))).toThrow(/type/);
  });
});

describe("API server", () => {
  let store: MemoryStore;
  let server: Server;
  let base: string;

  async function start(options: Parameters<typeof createApiServer>[1] = {}): Promise<void> {
    server = createApiServer(store, options);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }

  beforeEach(async () => {
    store = new MemoryStore();
    await store.commit({
      events: [
        makeIndexedEvent({ ledger: 10, contract: 1, name: "transfer" }),
        makeIndexedEvent({ ledger: 20, contract: 1, name: "mint" }),
        makeIndexedEvent({ ledger: 30, contract: 2, name: "transfer" }),
      ],
      checkpoint: { stream: "default", cursor: "c", ledger: 30 },
    });
    await store.recordGap({ stream: "default", fromLedger: 1, toLedger: 9 });
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("serves /health", async () => {
    await start();
    const res = await fetch(`${base}/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("filters events by contract and topic", async () => {
    await start();
    const res = await fetch(`${base}/events?contractId=${contractAddress(1)}&topic0=transfer`);
    const body = (await res.json()) as { events: { ledger: number }[]; nextCursor: string | null };
    expect(res.status).toBe(200);
    expect(body.events.map((e) => e.ledger)).toEqual([10]);
    expect(body.nextCursor).toBeNull();
  });

  it("paginates with nextCursor", async () => {
    await start();
    const first = (await (await fetch(`${base}/events?limit=2`)).json()) as {
      events: { ledger: number }[];
      nextCursor: string;
    };
    expect(first.events.map((e) => e.ledger)).toEqual([10, 20]);
    const second = (await (
      await fetch(`${base}/events?limit=2&after=${first.nextCursor}`)
    ).json()) as { events: { ledger: number }[]; nextCursor: string | null };
    expect(second.events.map((e) => e.ledger)).toEqual([30]);
    expect(second.nextCursor).toBeNull();
  });

  it("returns 400 with a message for invalid parameters", async () => {
    await start();
    const res = await fetch(`${base}/events?limit=banana`);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch(/limit/);
  });

  it("lists gaps", async () => {
    await start();
    const body = (await (await fetch(`${base}/gaps`)).json()) as { gaps: unknown[] };
    expect(body.gaps).toHaveLength(1);
  });

  it("returns 404 for unknown routes and 405 for non-GET", async () => {
    await start();
    expect((await fetch(`${base}/nope`)).status).toBe(404);
    const post = await fetch(`${base}/events`, { method: "POST" });
    expect(post.status).toBe(405);
    expect(post.headers.get("allow")).toBe("GET");
  });

  it("never serialises bigint values as numbers", async () => {
    await store.commit({
      events: [makeIndexedEvent({ ledger: 40, value: 10n ** 30n })],
      checkpoint: { stream: "default", cursor: "c2", ledger: 40 },
    });
    await start();
    const res = await fetch(`${base}/events?fromLedger=40`);
    const body = (await res.json()) as { events: { decodedValue: unknown }[] };
    expect(body.events[0]?.decodedValue).toBe("1000000000000000000000000000000");
  });

  describe("bearer token", () => {
    beforeEach(async () => {
      await start({ apiToken: "s3cret" });
    });

    it("keeps /health public", async () => {
      expect((await fetch(`${base}/health`)).status).toBe(200);
    });

    it("rejects missing or wrong tokens", async () => {
      expect((await fetch(`${base}/events`)).status).toBe(401);
      const wrong = await fetch(`${base}/events`, { headers: { authorization: "Bearer nope" } });
      expect(wrong.status).toBe(401);
    });

    it("accepts the right token", async () => {
      const res = await fetch(`${base}/events`, { headers: { authorization: "Bearer s3cret" } });
      expect(res.status).toBe(200);
    });
  });
});
