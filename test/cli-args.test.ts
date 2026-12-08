import { describe, expect, it } from "vitest";
import { parseCli } from "../src/cli-args.js";
import { symbolTopic } from "../src/filters.js";
import { contractAddress } from "./helpers.js";

describe("parseCli", () => {
  it("shows help with no arguments, help, or -h", () => {
    expect(parseCli([])).toEqual({ command: "help" });
    expect(parseCli(["help"])).toEqual({ command: "help" });
    expect(parseCli(["-h"])).toEqual({ command: "help" });
  });

  it("parses a full run command", () => {
    const c1 = contractAddress(1);
    const config = parseCli([
      "run",
      "--rpc-url",
      "https://rpc.example",
      "--db",
      "/tmp/x.db",
      "--contract",
      c1,
      "--topic",
      "transfer,*,*",
      "--start-ledger",
      "1000",
      "--page-size",
      "50",
      "--poll-interval",
      "2000",
      "--serve",
      "8080",
      "--stream",
      "tokens",
    ]);
    expect(config).toEqual({
      command: "run",
      rpcUrl: "https://rpc.example",
      dbPath: "/tmp/x.db",
      stream: "tokens",
      filters: [
        { type: "contract", contractIds: [c1], topics: [[symbolTopic("transfer"), "*", "*"]] },
      ],
      startLedger: 1000,
      pageSize: 50,
      pollIntervalMs: 2000,
      servePort: 8080,
      host: "127.0.0.1",
      logLevel: "info",
    });
  });

  it("accepts repeated --contract and --topic", () => {
    const config = parseCli(
      [
        "run",
        "--contract",
        contractAddress(1),
        "--contract",
        contractAddress(2),
        "--topic",
        "a",
        "--topic",
        "b",
      ],
      { EVENTKEEPER_RPC_URL: "http://localhost:8000" },
    );
    expect(config.command).toBe("run");
    if (config.command !== "run") return;
    expect(config.filters[0]?.contractIds).toHaveLength(2);
    expect(config.filters[0]?.topics).toHaveLength(2);
  });

  it("falls back to environment variables", () => {
    const config = parseCli(["run"], {
      EVENTKEEPER_RPC_URL: "http://localhost:8000",
      EVENTKEEPER_DB: "/data/ek.db",
      EVENTKEEPER_API_TOKEN: "tok",
    });
    expect(config).toMatchObject({
      rpcUrl: "http://localhost:8000",
      dbPath: "/data/ek.db",
      apiToken: "tok",
    });
  });

  it("lets flags override environment variables", () => {
    const config = parseCli(["run", "--rpc-url", "http://flag"], {
      EVENTKEEPER_RPC_URL: "http://env",
    });
    expect(config).toMatchObject({ rpcUrl: "http://flag" });
  });

  it("requires an RPC URL for run", () => {
    expect(() => parseCli(["run"])).toThrow(/--rpc-url/);
  });

  it("validates numeric options", () => {
    const base = ["run", "--rpc-url", "http://x"];
    expect(() => parseCli([...base, "--start-ledger", "abc"])).toThrow(/--start-ledger/);
    expect(() => parseCli([...base, "--page-size", "0"])).toThrow(/--page-size/);
    expect(() => parseCli([...base, "--poll-interval", "5"])).toThrow(/--poll-interval/);
    expect(() => parseCli([...base, "--serve", "-1"])).toThrow();
  });

  it("validates --type and --log-level", () => {
    const base = ["run", "--rpc-url", "http://x"];
    expect(() => parseCli([...base, "--type", "bogus"])).toThrow(/--type/);
    expect(() => parseCli([...base, "--log-level", "loud"])).toThrow(/--log-level/);
  });

  it("rejects unknown commands and unknown flags", () => {
    expect(() => parseCli(["explode"])).toThrow(/Unknown command/);
    expect(() => parseCli(["run", "--nope"])).toThrow();
  });

  it("parses query options", () => {
    const c1 = contractAddress(1);
    expect(
      parseCli([
        "query",
        "--db",
        "x.db",
        "--contract",
        c1,
        "--topic0",
        "mint",
        "--from-ledger",
        "5",
        "--to-ledger",
        "9",
        "--limit",
        "10",
        "--after",
        "abc-1",
      ]),
    ).toEqual({
      command: "query",
      dbPath: "x.db",
      query: {
        contractId: c1,
        topic0: "mint",
        fromLedger: 5,
        toLedger: 9,
        limit: 10,
        after: "abc-1",
      },
    });
  });

  it("parses gaps", () => {
    expect(parseCli(["gaps", "--stream", "s"])).toMatchObject({ command: "gaps", stream: "s" });
    expect(parseCli(["gaps"])).toEqual({ command: "gaps", dbPath: "./eventkeeper.db" });
  });
});
