---
title: "feat(ops): expose Prometheus metrics on /metrics"
complexity: medium
labels: [help wanted, area: ops, area: api, complexity: medium]
---

## Description

Operators need to alert on an indexer that has stalled or is falling behind. Right now the only signal is logs.

## Requirements

- [ ] `GET /metrics` returns Prometheus text format (0.0.4). Public like `/health` unless a token is configured, in which case it requires the token.
- [ ] Metrics: `eventkeeper_events_indexed_total`, `eventkeeper_rpc_requests_total{method,outcome}`, `eventkeeper_rpc_retries_total`, `eventkeeper_last_indexed_ledger{stream}`, `eventkeeper_rpc_latest_ledger`, `eventkeeper_lag_ledgers{stream}`, `eventkeeper_gaps_total{stream}`.
- [ ] No new runtime dependency: write a minimal registry (counters and gauges) in `src/metrics.ts`.
- [ ] The `Indexer` accepts an optional `metrics` object and works unchanged without one.

## Suggested approach

- Define a small `Metrics` interface so the indexer calls `metrics.inc(...)`/`metrics.set(...)` and the registry renders text.
- Escape label values per the exposition format.

## Files likely involved

- src/metrics.ts (new)
- `src/indexer.ts`
- `src/api.ts`
- `src/cli.ts`
- `README.md`
- test/metrics.test.ts (new)

## Testing

- Registry rendering tests (escaping, label ordering, HELP/TYPE lines).
- Indexer test: after a run against `FakeRpc`, counters and gauges have expected values.
- API test for `/metrics` including auth.

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **Medium** (150 points when run in the Stellar Wave Program)
