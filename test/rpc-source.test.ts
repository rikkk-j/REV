import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { nativeToScVal } from "@stellar/stellar-sdk";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Indexer } from "../src/indexer.js";
import { createRpcSource } from "../src/rpc.js";
import { MemoryStore } from "../src/store/memory.js";
import { symbolTopic } from "../src/filters.js";
import { contractAddress, eventId, instantSleep } from "./helpers.js";

interface RpcCall {
  method: string;
  params: Record<string, unknown>;
}

/**
 * A local JSON-RPC server speaking the wire format of Stellar RPC, so the real
 * `createRpcSource` (and therefore `@stellar/stellar-sdk`) is exercised without
 * network access.
 */
describe("createRpcSource against a local JSON-RPC server", () => {
  let server: Server;
  let url: string;
  let calls: RpcCall[];

  const rawEvent = (ledger: number) => ({
    id: eventId(ledger, 1),
    type: "contract",
    ledger,
    ledgerClosedAt: "2026-01-01T00:00:00Z",
    contractId: contractAddress(1),
    topic: [nativeToScVal("transfer", { type: "symbol" }).toXDR("base64")],
    value: nativeToScVal(500n, { type: "i128" }).toXDR("base64"),
    inSuccessfulContractCall: true,
    txHash: "ab".repeat(32),
    transactionIndex: 1,
    operationIndex: 0,
  });

  beforeEach(async () => {
    calls = [];
    server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c: Buffer) => chunks.push(c));
      req.on("end", () => {
        const body = JSON.parse(Buffer.concat(chunks).toString()) as {
          id: number | string;
          method: string;
          params: Record<string, unknown>;
        };
        calls.push({ method: body.method, params: body.params });
        let result: unknown;
        if (body.method === "getHealth") {
          result = {
            status: "healthy",
            latestLedger: 1000,
            oldestLedger: 880,
            ledgerRetentionWindow: 120,
          };
        } else if (body.method === "getEvents") {
          result = {
            events: [rawEvent(900), rawEvent(901)],
            cursor: eventId(901, 1),
            latestLedger: 1000,
            oldestLedger: 880,
            latestLedgerCloseTime: "1767225600",
            oldestLedgerCloseTime: "1767225000",
          };
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result }));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("reads health", async () => {
    expect(await createRpcSource(url).getHealth()).toEqual({
      latestLedger: 1000,
      oldestLedger: 880,
    });
  });

  it("parses events and sends a start-ledger request", async () => {
    const source = createRpcSource(url);
    const res = await source.getEvents({
      filters: [{ type: "contract", contractIds: [contractAddress(1)] }],
      limit: 50,
      startLedger: 900,
    });

    expect(res.events).toHaveLength(2);
    expect(res.events[0]).toMatchObject({
      ledger: 900,
      type: "contract",
      contractId: contractAddress(1),
      txHash: "ab".repeat(32),
    });
    expect(res.cursor).toBe(eventId(901, 1));
    expect(res.oldestLedger).toBe(880);

    const sent = calls.find((c) => c.method === "getEvents")?.params;
    expect(sent).toMatchObject({
      startLedger: 900,
      filters: [{ type: "contract", contractIds: [contractAddress(1)] }],
    });
  });

  it("sends the cursor and no start ledger when resuming", async () => {
    await createRpcSource(url).getEvents({
      filters: [{ type: "contract" }],
      limit: 10,
      cursor: eventId(901, 1),
    });
    const sent = calls.find((c) => c.method === "getEvents")?.params as {
      startLedger?: unknown;
      pagination?: { cursor?: string; limit?: number };
    };
    expect(sent.startLedger).toBeUndefined();
    expect(sent.pagination).toMatchObject({ cursor: eventId(901, 1), limit: 10 });
  });

  it("passes topic filters through untouched", async () => {
    const topics = [[symbolTopic("transfer"), "*", "*"]];
    await createRpcSource(url).getEvents({ filters: [{ topics }], limit: 5, startLedger: 900 });
    const sent = calls.find((c) => c.method === "getEvents")?.params as {
      filters: { topics: string[][] }[];
    };
    expect(sent.filters[0]?.topics).toEqual(topics);
  });

  it("drives a full Indexer run end to end", async () => {
    const store = new MemoryStore();
    await store.init();
    const indexer = new Indexer({
      source: createRpcSource(url),
      store,
      filters: [{ type: "contract", contractIds: [contractAddress(1)] }],
      pageSize: 10,
      sleep: instantSleep(),
    });

    const result = await indexer.runOnce();
    expect(result.inserted).toBe(2);
    const { events } = await store.query({ topic0: "transfer" });
    expect(events.map((e) => e.ledger)).toEqual([900, 901]);
    expect(events[0]?.decodedValue).toBe("500");
  });
});
