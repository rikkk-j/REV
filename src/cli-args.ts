import { parseArgs } from "node:util";
import { isEventType, parseTopicSpec } from "./filters.js";
import type { EventFilterSpec, EventQuery } from "./types.js";

export const USAGE = `eventkeeper - self-hosted Soroban event indexer

Usage:
  eventkeeper run   --rpc-url <url> [--db <path>] [--contract <C...>]... [--topic <spec>]...
                    [--type <contract|system>] [--start-ledger <n>]
                    [--page-size <n>] [--poll-interval <ms>] [--stream <name>]
                    [--serve <port>] [--host <addr>] [--log-level <level>]
  eventkeeper query [--db <path>] [--contract <C...>] [--topic0 <name>] [--type <t>]
                    [--from-ledger <n>] [--to-ledger <n>] [--limit <n>] [--after <id>]
  eventkeeper gaps  [--db <path>] [--stream <name>]

Options may also be set through environment variables:
  EVENTKEEPER_RPC_URL, EVENTKEEPER_DB, EVENTKEEPER_API_TOKEN

Topic specs are comma-separated symbols; "*" matches anything: --topic "transfer,*,*"
`;

export interface RunConfig {
  command: "run";
  rpcUrl: string;
  dbPath: string;
  stream: string;
  filters: EventFilterSpec[];
  startLedger?: number;
  pageSize?: number;
  pollIntervalMs?: number;
  servePort?: number;
  host: string;
  apiToken?: string;
  logLevel: "debug" | "info" | "warn" | "error";
}

export interface QueryConfig {
  command: "query";
  dbPath: string;
  query: EventQuery;
}

export interface GapsConfig {
  command: "gaps";
  dbPath: string;
  stream?: string;
}

export type CliConfig = RunConfig | QueryConfig | GapsConfig | { command: "help" };

function int(name: string, raw: string | undefined, min = 0): number | undefined {
  if (raw === undefined) return undefined;
  if (!/^\d+$/.test(raw) || Number(raw) < min) {
    throw new Error(`--${name} must be an integer >= ${min}`);
  }
  return Number(raw);
}

/** Parse argv (without the node/script prefix) and env into a typed config. */
export function parseCli(argv: string[], env: NodeJS.ProcessEnv = {}): CliConfig {
  const [command, ...rest] = argv;
  if (!command || command === "help" || command === "--help" || command === "-h") {
    return { command: "help" };
  }

  const { values } = parseArgs({
    args: rest,
    allowPositionals: false,
    options: {
      "rpc-url": { type: "string" },
      db: { type: "string" },
      stream: { type: "string" },
      contract: { type: "string", multiple: true },
      topic: { type: "string", multiple: true },
      topic0: { type: "string" },
      type: { type: "string" },
      "start-ledger": { type: "string" },
      "from-ledger": { type: "string" },
      "to-ledger": { type: "string" },
      "page-size": { type: "string" },
      "poll-interval": { type: "string" },
      limit: { type: "string" },
      after: { type: "string" },
      serve: { type: "string" },
      host: { type: "string" },
      "log-level": { type: "string" },
    },
  });

  const dbPath = values.db ?? env["EVENTKEEPER_DB"] ?? "./eventkeeper.db";
  const type = values.type;
  if (type !== undefined && !isEventType(type)) {
    throw new Error("--type must be contract or system");
  }

  switch (command) {
    case "run": {
      const rpcUrl = values["rpc-url"] ?? env["EVENTKEEPER_RPC_URL"];
      if (!rpcUrl) throw new Error("--rpc-url (or EVENTKEEPER_RPC_URL) is required");
      const contracts = values.contract ?? [];
      const topics = (values.topic ?? []).map(parseTopicSpec);
      const filter: EventFilterSpec = {
        type: type && isEventType(type) ? type : "contract",
        ...(contracts.length ? { contractIds: contracts } : {}),
        ...(topics.length ? { topics } : {}),
      };
      const level = values["log-level"] ?? "info";
      if (!["debug", "info", "warn", "error"].includes(level)) {
        throw new Error("--log-level must be debug, info, warn or error");
      }
      const config: RunConfig = {
        command: "run",
        rpcUrl,
        dbPath,
        stream: values.stream ?? "default",
        filters: [filter],
        host: values.host ?? "127.0.0.1",
        logLevel: level as RunConfig["logLevel"],
      };
      const startLedger = int("start-ledger", values["start-ledger"], 1);
      if (startLedger !== undefined) config.startLedger = startLedger;
      const pageSize = int("page-size", values["page-size"], 1);
      if (pageSize !== undefined) config.pageSize = pageSize;
      const poll = int("poll-interval", values["poll-interval"], 100);
      if (poll !== undefined) config.pollIntervalMs = poll;
      const port = int("serve", values.serve, 0);
      if (port !== undefined) config.servePort = port;
      const token = env["EVENTKEEPER_API_TOKEN"];
      if (token) config.apiToken = token;
      return config;
    }
    case "query": {
      const query: EventQuery = {};
      if (values.contract?.[0]) query.contractId = values.contract[0];
      if (values.topic0) query.topic0 = values.topic0;
      if (type && isEventType(type)) query.type = type;
      const from = int("from-ledger", values["from-ledger"]);
      if (from !== undefined) query.fromLedger = from;
      const to = int("to-ledger", values["to-ledger"]);
      if (to !== undefined) query.toLedger = to;
      const limit = int("limit", values.limit, 1);
      if (limit !== undefined) query.limit = limit;
      if (values.after) query.after = values.after;
      return { command: "query", dbPath, query };
    }
    case "gaps":
      return { command: "gaps", dbPath, ...(values.stream ? { stream: values.stream } : {}) };
    default:
      throw new Error(`Unknown command "${command}". Run "eventkeeper help".`);
  }
}
