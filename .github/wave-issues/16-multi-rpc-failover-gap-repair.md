---
title: "feat(core): multi-RPC failover and gap repair from a longer-retention RPC"
complexity: high
labels: [help wanted, area: core, complexity: high]
---

## Description

A single RPC endpoint is a single point of failure, and gaps (events lost when the indexer was down longer than the retention window) are currently permanent. Some providers keep a longer history than public endpoints. Using them to repair gaps would make eventkeeper trustworthy for audits.

## Requirements

- [ ] `FailoverRpcSource` implementing `RpcSource` over an ordered list of sources: on error it retries the next source; it remembers a healthy source and periodically re-probes the preferred one. Consistent cursors: a cursor is only reused on the source that issued it or after a safe `startLedger` restart (document the rule you chose).
- [ ] New `eventkeeper repair --rpc-url <archive> [--stream name]` command that reads recorded gaps, fetches events for exactly those ledger ranges from the given RPC (using `startLedger`/`endLedger`), commits them, and marks the gap as repaired (`repaired_at` column) only if the RPC's `oldestLedger` covers the whole range.
- [ ] Partially covered gaps are split: the covered part is repaired, the rest stays open.
- [ ] `/gaps` includes `repairedAt` and supports `?open=true`.
- [ ] Repair is idempotent and safe to run concurrently with `run` (inserts are ignored on conflict).
- [ ] Documentation explains provider requirements and the limits of what can be recovered.

## Suggested approach

- Add `markGapRepaired` and `splitGap` to `EventStore` and implement in both stores (extend the shared tests).
- Drive repair through the existing `Indexer` with an `endLedger` option, or write a focused `repairGap` function; justify the choice in the PR.

## Files likely involved

- src/rpc-failover.ts (new)
- src/repair.ts (new)
- `src/types.ts`
- `src/store/*.ts`
- `src/cli*.ts`
- `src/api.ts`
- docs/gaps-and-repair.md (new)
- `tests for each`

## Testing

- Failover: first source down, both down, recovery to preferred.
- Repair: full cover, partial cover (split), no cover, idempotent re-run, concurrent run.
- Store suite additions.

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **High** (200 points when run in the Stellar Wave Program)
