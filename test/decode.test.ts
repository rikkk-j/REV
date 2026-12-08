import { nativeToScVal, type xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { decodeScVal, decodeScValBase64, toJsonSafe } from "../src/decode.js";
import { contractAddress } from "./helpers.js";

describe("toJsonSafe", () => {
  it("turns bigint into a decimal string without precision loss", () => {
    expect(toJsonSafe(170141183460469231731687303715884105727n)).toBe(
      "170141183460469231731687303715884105727",
    );
  });

  it("turns bytes into hex", () => {
    expect(toJsonSafe(Buffer.from([0xde, 0xad, 0xbe, 0xef]))).toBe("deadbeef");
    expect(toJsonSafe(new Uint8Array([1, 2]))).toBe("0102");
  });

  it("converts Maps with string keys to objects and others to pair arrays", () => {
    expect(toJsonSafe(new Map([["a", 1n]]))).toEqual({ a: "1" });
    expect(toJsonSafe(new Map([[1n, "x"]]))).toEqual([["1", "x"]]);
  });

  it("recurses through arrays and objects", () => {
    expect(toJsonSafe({ a: [1n, { b: 2n }] })).toEqual({ a: ["1", { b: "2" }] });
  });

  it("passes primitives through", () => {
    expect(toJsonSafe("x")).toBe("x");
    expect(toJsonSafe(null)).toBeNull();
    expect(toJsonSafe(true)).toBe(true);
  });

  it("produces output that JSON.stringify accepts", () => {
    expect(() => JSON.stringify(toJsonSafe({ n: 10n ** 30n }))).not.toThrow();
  });
});

describe("decodeScVal", () => {
  it("decodes symbols and strings", () => {
    expect(decodeScVal(nativeToScVal("transfer", { type: "symbol" }))).toBe("transfer");
    expect(decodeScVal(nativeToScVal("hello", { type: "string" }))).toBe("hello");
  });

  it("decodes i128 to a string", () => {
    expect(decodeScVal(nativeToScVal(1_000_000_000_000n, { type: "i128" }))).toBe("1000000000000");
  });

  it("decodes contract addresses to strkeys", () => {
    const addr = contractAddress(7);
    expect(decodeScVal(nativeToScVal(addr, { type: "address" }))).toBe(addr);
  });

  it("decodes maps", () => {
    const value = nativeToScVal(
      { amount: 5n, memo: "hi" },
      { type: { amount: ["symbol", "i128"], memo: ["symbol", "string"] } },
    );
    expect(decodeScVal(value)).toEqual({ amount: "5", memo: "hi" });
  });

  it("returns null instead of throwing for undecodable values", () => {
    const bad = { switch: () => ({ name: "scvUnknown" }) } as unknown as xdr.ScVal;
    expect(decodeScVal(bad)).toBeNull();
  });
});

describe("decodeScValBase64", () => {
  it("round-trips a base64 ScVal", () => {
    const b64 = nativeToScVal("mint", { type: "symbol" }).toXDR("base64");
    expect(decodeScValBase64(b64)).toBe("mint");
  });

  it("returns null for malformed input", () => {
    expect(decodeScValBase64("not-xdr")).toBeNull();
  });
});
