import { nativeToScVal } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { isEventType, parseTopicSpec, symbolTopic, validateFilters } from "../src/filters.js";
import { contractAddress } from "./helpers.js";

describe("symbolTopic / parseTopicSpec", () => {
  it("encodes a symbol as base64 XDR", () => {
    expect(symbolTopic("transfer")).toBe(
      nativeToScVal("transfer", { type: "symbol" }).toXDR("base64"),
    );
  });

  it("keeps wildcards and encodes other segments", () => {
    expect(parseTopicSpec("transfer,*,*")).toEqual([symbolTopic("transfer"), "*", "*"]);
  });

  it("trims whitespace", () => {
    expect(parseTopicSpec(" mint , * ")).toEqual([symbolTopic("mint"), "*"]);
  });

  it("rejects empty segments", () => {
    expect(() => parseTopicSpec("transfer,,*")).toThrow(/non-empty/);
    expect(() => parseTopicSpec("")).toThrow(/non-empty/);
  });
});

describe("isEventType", () => {
  it("accepts contract and system only", () => {
    expect(isEventType("contract")).toBe(true);
    expect(isEventType("system")).toBe(true);
    expect(isEventType("other")).toBe(false);
  });
});

describe("validateFilters", () => {
  it("accepts a valid filter", () => {
    expect(() =>
      validateFilters([{ type: "contract", contractIds: [contractAddress(1)], topics: [["*"]] }]),
    ).not.toThrow();
  });

  it("requires at least one filter", () => {
    expect(() => validateFilters([])).toThrow(/At least one/);
  });

  it("enforces the RPC limit of 5 filters", () => {
    expect(() => validateFilters(Array.from({ length: 6 }, () => ({})))).toThrow(
      /at most 5 filters/,
    );
  });

  it("enforces the RPC limit of 5 contract ids per filter", () => {
    const ids = Array.from({ length: 6 }, (_, i) => contractAddress(i + 1));
    expect(() => validateFilters([{ contractIds: ids }])).toThrow(/5 contract ids/);
  });

  it("enforces the RPC limit of 1-4 segments per topic filter", () => {
    expect(() => validateFilters([{ topics: [[]] }])).toThrow(/1-4 segments/);
    expect(() => validateFilters([{ topics: [["*", "*", "*", "*", "*"]] }])).toThrow(
      /1-4 segments/,
    );
    expect(() => validateFilters([{ topics: [["*", "*", "*", "*"]] }])).not.toThrow();
  });

  it("does not cap the number of topic filters, which the RPC docs leave unbounded", () => {
    expect(() =>
      validateFilters([{ topics: Array.from({ length: 8 }, () => ["*"]) }]),
    ).not.toThrow();
  });

  it("rejects unknown event types", () => {
    expect(() => validateFilters([{ type: "nope" as never }])).toThrow(/Unknown event type/);
  });
});
