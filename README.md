# soroban-eventkeeper

[![CI](https://github.com/OWNER/soroban-eventkeeper/actions/workflows/ci.yml/badge.svg)](https://github.com/OWNER/soroban-eventkeeper/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A small, self-hostable **Soroban contract event indexer** for Stellar, written in TypeScript.

It streams events from Stellar RPC into durable storage and serves them over a REST API, so your
app can query a contract's full history instead of only what the RPC still remembers.

> **Status: alpha (v0.1.0).** The core, storage, API and CLI are covered by an automated test suite.
> See [Project status](#project-status) for what has and has not been verified yet.

## Why this exists

Stellar RPC's `getEvents` only covers a limited window of recent ledgers. Each operator sets it with
`history-retention-window`; the default is 120,960 ledgers, about 7 days. Anything older is gone from
that node. Apps that need history (balances, activity feeds, analytics, audits) must ingest events
themselves, and today most teams re-implement the same polling loop, cursor handling and retry logic
from scratch.

eventkeeper is that loop, done once:

- **Resumable.** A checkpoint is committed atomically with each batch of events, so a crash or
  restart never loses or duplicates events.
- **Honest about gaps.** If the indexer was offline long enough for the RPC to prune ledgers it had
  not read yet, eventkeeper records the missing ledger range instead of silently skipping it.
- **Decoded and raw.** Every event keeps its raw base64 XDR _and_ a JSON-safe decoded form
  (`i128` as a decimal string, bytes as hex, addresses as strkeys).
- **Zero native dependencies.** Storage uses Node's built-in `node:sqlite`. Nothing to compile.
- **Usable as a CLI or a library**, with a pluggable `RpcSource` and `EventStore`.

## Requirements

- Node.js **22.12 or newer** (uses `node:sqlite`, which currently prints an `ExperimentalWarning`)
- A Stellar RPC endpoint, e.g. `https://soroban-testnet.stellar.org`

## Quick start

```bash
git clone https://github.com/OWNER/soroban-eventkeeper.git
cd soroban-eventkeeper
npm ci
npm run build

# Index every `transfer` event from one contract and expose an API on localhost:8080
node dist/cli.js run \
  --rpc-url https://soroban-testnet.stellar.org \
  --contract CXXXXXXXX...YOUR_CONTRACT_ID \
  --topic "transfer,*,*" \
  --serve 8080
```

In another terminal:

```bash
curl "http://127.0.0.1:8080/events?topic0=transfer&limit=10"
node dist/cli.js query --topic0 transfer --limit 10
node dist/cli.js gaps
```

## CLI

| Command             | What it does                                               |
| ------------------- | ---------------------------------------------------------- |
| `eventkeeper run`   | Index events continuously. Optionally serves the REST API. |
| `eventkeeper query` | Print stored events as JSON.                               |
| `eventkeeper gaps`  | Print recorded ledger gaps as JSON.                        |

Run `eventkeeper help` for every flag. Common ones:

| Flag                                | Meaning                                                        |
| ----------------------------------- | -------------------------------------------------------------- |
| `--rpc-url` / `EVENTKEEPER_RPC_URL` | Stellar RPC endpoint (required for `run`)                      |
| `--db` / `EVENTKEEPER_DB`           | SQLite file. Default `./eventkeeper.db`                        |
| `--contract <C...>`                 | Contract to index. Repeat for up to 5.                         |
| `--topic "<a>,<b>,*"`               | Topic filter. Segments are Soroban symbols; `*` is a wildcard. |
| `--start-ledger <n>`                | First ledger for a new stream. Default: oldest the RPC has.    |
| `--serve <port>`                    | Also serve the REST API. Binds to `127.0.0.1` unless `--host`. |
| `EVENTKEEPER_API_TOKEN`             | If set, the API requires `Authorization: Bearer <token>`.      |

## REST API

| Route                                                                       | Description                           |
| --------------------------------------------------------------------------- | ------------------------------------- |
| `GET /health`                                                               | Liveness probe. Always public.        |
| `GET /events?contractId=&type=&topic0=&fromLedger=&toLedger=&limit=&after=` | Page through events, oldest first.    |
| `GET /gaps?stream=`                                                         | Ledger ranges that could not be read. |

`/events` returns `{ "events": [...], "nextCursor": "<id> | null" }`. Pass `nextCursor` back as
`after` to get the next page. `limit` defaults to 100 and is capped at 1000.

## Use as a library

```ts
import { Indexer, SqliteStore, createRpcSource, parseTopicSpec } from "soroban-eventkeeper";

const store = new SqliteStore("./events.db");
await store.init();

const indexer = new Indexer({
  source: createRpcSource("https://soroban-testnet.stellar.org"),
  store,
  filters: [
    {
      type: "contract",
      contractIds: ["CXXXXXXXX...YOUR_CONTRACT_ID"],
      topics: [parseTopicSpec("transfer,*,*")],
    },
  ],
});

process.once("SIGINT", () => indexer.stop());
await indexer.start(); // polls until stop() is called

const { events, nextCursor } = await store.query({ topic0: "transfer", limit: 50 });
```

Implement `RpcSource` or `EventStore` (see [`src/types.ts`](src/types.ts) and
[`src/rpc.ts`](src/rpc.ts)) to plug in another transport or database.

## How gap detection works

The indexer stores, with every batch, the RPC cursor and the highest ledger it has scanned. On the
next run it asks the RPC for its `oldestLedger`. If `checkpoint.ledger + 1 < oldestLedger`, the ledgers
in between have been pruned, so eventkeeper records that range in the `gaps` table, logs a warning and
restarts from the oldest available ledger. Gaps are conservative: a recorded gap means events _may_
have been missed for that range.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full design.

## Limits to be aware of

- Stellar RPC allows at most 5 filters per request, 5 contract ids per filter and 1-4 segments per
  topic filter ([getEvents docs](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getEvents)).
  eventkeeper validates this up front. Indexing more contracts than that needs several
  streams (see the roadmap).
- Events older than the RPC retention window when you first start cannot be recovered from RPC.
  Use `--start-ledger` to ask for an earlier ledger, and eventkeeper will record the shortfall as a gap.
- The API is read-only and has no rate limiting. Keep it on localhost or behind a reverse proxy.

## Project status

| Area                                                                    | Verified how                                                      |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Decoding, filters, stores, indexer loop, gap logic, API, CLI args       | Unit tests (`npm test`)                                           |
| `createRpcSource` request/response handling with `@stellar/stellar-sdk` | Test against a local JSON-RPC server speaking the RPC wire format |
| End-to-end `run` + API + graceful shutdown                              | Manual run against a local fake RPC                               |
| Live public testnet/mainnet RPC                                         | **Not yet verified.** Tracked in the roadmap.                     |

## Roadmap

See [ROADMAP.md](ROADMAP.md). Open issues are the best place to find something to work on.

## Contributing

Contributions are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Issues labelled
`good first issue` are small, self-contained and come with acceptance criteria and test notes.

This repository participates in the [Stellar Wave Program](https://www.drips.network/wave/stellar)
on Drips Wave once approved; issues in the program carry the `Stellar Wave` label.

## Security

Please report vulnerabilities privately. See [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
#   R E V  
 