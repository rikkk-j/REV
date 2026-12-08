import { describe, expect, it } from "vitest";
import { ledgerFromCursor, toIndexedEvent } from "../src/normalize.js";
import { contractAddress, eventId, makeRpcEvent } from "./helpers.js";

describe("ledgerFromCursor", () => {
  it("extracts the ledger from the upper 32 bits of the TOID", () => {
    expect(ledgerFromCursor(eventId(123_456, 2))).toBe(123_456);
    expect(ledgerFromCursor(eventId(1))).toBe(1);
  });

  it("works for large ledger numbers (TOIDs are signed 64-bit, so ledgers stay below 2^31)", () => {
    expect(ledgerFromCursor(eventId(2_000_000_000))).toBe(2_000_000_000);
  });

  it("returns null for strings that are not cursors", () => {
    expect(ledgerFromCursor("")).toBeNull();
    expect(ledgerFromCursor("abc")).toBeNull();
    expect(ledgerFromCursor("123")).toBeNull();
    expect(ledgerFromCursor("0000000000000000001-xyz")).toBeNull();
  });
});

describe("toIndexedEvent", () => {
  it("keeps raw XDR and adds decoded fields", () => {
    const rpcEvent = makeRpcEvent({ ledger: 50, contract: 3, name: "mint", value: 42n });
    const indexed = toIndexedEvent(rpcEvent);

    expect(indexed.id).toBe(rpcEvent.id);
    expect(indexed.contractId).toBe(contractAddress(3));
    expect(indexed.ledger).toBe(50);
    expect(indexed.topics).toHaveLength(1);
    expect(typeof indexed.topics[0]).toBe("string");
    expect(indexed.decodedTopics).toEqual(["mint"]);
    expect(indexed.decodedValue).toBe("42");
  });

  it("sets contractId to null when the event has none", () => {
    const { contractId: _omit, ...rest } = makeRpcEvent({ ledger: 1 });
    expect(toIndexedEvent(rest).contractId).toBeNull();
  });
});
