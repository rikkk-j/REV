# Architecture

eventkeeper is deliberately small. Four pieces, each behind an interface.

```
 Stellar RPC ──▶ RpcSource ──▶ Indexer ──▶ EventStore ──▶ REST API / CLI query
                  (rpc.ts)     (indexer.ts)  (store/*)       (api.ts, cli.ts)
```

## Components

### `RpcSource` (`src/rpc.ts`)

The slice of Stellar RPC the indexer needs: `getHealth()` and `getEvents()`. The default
implementation, `createRpcSource`, wraps `rpc.Server` from `@stellar/stellar-sdk`. Because the
indexer only depends on the interface, tests use an in-memory fake (`test/helpers.ts`) and future work
can add failover or archive-backed sources.

### `Indexer` (`src/indexer.ts`)

`runOnce()` does one catch-up pass; `start()` calls it in a loop with polling and graceful `stop()`.

1. Ask the RPC for `getHealth()` (latest and oldest ledger).
2. Load the stream's checkpoint from the store.
3. Pick where to read from:
   - **Existing checkpoint within retention:** resume with the saved RPC cursor.
   - **Checkpoint older than `oldestLedger`:** record a gap, clear the checkpoint, restart at `oldestLedger`.
   - **No checkpoint:** start at `startLedger` (clamped to `oldestLedger`; a clamp is recorded as a gap) or at `oldestLedger`.
4. Loop: fetch a page, normalise events, `store.commit({ events, checkpoint })`, continue with the
   new cursor until a page comes back not full.

Each RPC call is wrapped in retry with exponential backoff (`retryBaseMs`, `maxBackoffMs`,
`maxRetries`). `start()` never crashes on a failed run; it logs and tries again after a back-off.

### `EventStore` (`src/types.ts`, `src/store/*`)

```ts
commit({ events, checkpoint }): Promise<number>   // atomic; inserts are idempotent by event id
getCheckpoint(stream) / clearCheckpoint(stream)
recordGap(gap) / listGaps(stream?)
query(query): Promise<{ events, nextCursor }>      // ordered by event id, keyset pagination
```

Two implementations ship: `SqliteStore` (Node's built-in `node:sqlite`, WAL mode) and `MemoryStore`
(tests). The same behavioural test suite runs against both (`test/store.test.ts`); any new store
should be added to its `describe.each`.

### API and CLI (`src/api.ts`, `src/cli.ts`, `src/cli-args.ts`)

The API is a thin read-only layer over `store.query` using `node:http`. CLI argument parsing lives in
`cli-args.ts` as a pure function so it can be unit tested without spawning processes.

## Key design decisions

**Checkpoint and events commit together.** If they were written separately, a crash between the two
would either lose events (checkpoint ahead) or re-read them (events ahead). With one transaction,
recovery is just "start again from the checkpoint". Re-reads are harmless because inserts ignore
existing ids.

**Event ids are the ordering key.** An RPC event id is `<toid>-<eventIndex>`, zero-padded to a fixed
width, so lexicographic order equals chain order. That gives cheap keyset pagination (`id > ?`)
without offsets and a stable cursor for API clients.

**The ledger of a cursor is encoded in it.** The upper 32 bits of the 64-bit TOID are the ledger
sequence (`ledgerFromCursor`). The indexer uses this to track scan progress even when a page has no
events, so a quiet contract does not look like it has fallen behind.

**Raw and decoded are both stored.** Decoding can fail or change as contract specs evolve; the raw
XDR is the source of truth. Decoded values are made JSON-safe (`toJsonSafe`) so `i128`/`u256`
amounts are never silently rounded by JavaScript numbers.

**Gaps are recorded, never hidden.** Missing history is a correctness problem for consumers. The
`gaps` table and `/gaps` endpoint make it visible.

## Assumptions worth verifying against a live RPC

These are the behaviours the code relies on that the local tests simulate rather than observe:

1. An empty `getEvents` response returns a cursor whose ledger reflects how far the RPC scanned.
2. A page with fewer events than `limit` means the RPC has nothing more for the current filters right now.
3. `getHealth().oldestLedger` is the right retention boundary for `getEvents`.

If you can confirm or refute any of these on testnet, please open an issue with the RPC version and
the request/response.

## Testing approach

- Pure logic (decoding, filters, cursor parsing, CLI args) has focused unit tests.
- Stores share one behavioural suite.
- The indexer is tested against `FakeRpc`, which models retention, pagination and injected failures.
- `test/rpc-source.test.ts` runs the real `createRpcSource` against a local HTTP server that speaks
  the Stellar RPC JSON-RPC wire format, which catches SDK request/response mismatches without
  needing network access.
