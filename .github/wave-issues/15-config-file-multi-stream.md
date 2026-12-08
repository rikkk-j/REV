---
title: "feat(core): JSON config file with multiple streams and filter sharding"
complexity: high
labels: [help wanted, area: core, complexity: high]
---

## Description

A single CLI invocation can only describe one filter, and Stellar RPC limits a filter to 5 contract ids. Real deployments index dozens of contracts. The `stream` concept already exists in the store; the CLI and indexer need to exploit it.

## Requirements

- [ ] `eventkeeper run --config eventkeeper.json` loads and validates a config describing: RPC URL(s), database, API settings and a list of `streams`, each with `name`, `contractIds` (any number), optional `topics`, optional `startLedger`.
- [ ] A stream with more than 5 contract ids is automatically sharded into several internal sub-streams (`<name>#1`, `<name>#2`, ...), each with its own checkpoint, so every contract is indexed.
- [ ] All streams run concurrently in one process and stop together on SIGINT/SIGTERM.
- [ ] Validation errors name the JSON path (`streams[2].contractIds[1]: not a valid contract id`).
- [ ] Environment variable interpolation for secrets (`${EVENTKEEPER_API_TOKEN}`), never printed in logs.
- [ ] A JSON Schema file (`schema/eventkeeper.config.schema.json`) is published and referenced in the docs.
- [ ] Existing flag-based usage keeps working.

## Suggested approach

- Write a pure `loadConfig(text, env)` that returns a typed config or throws a path-aware error; test it heavily.
- Implement sharding as a pure function `shardContracts(ids, size = 5)` so it can be tested in isolation.
- Add a `StreamManager` that owns several `Indexer`s.

## Files likely involved

- src/config.ts (new)
- src/stream-manager.ts (new)
- `src/cli.ts`
- schema/eventkeeper.config.schema.json (new)
- docs/configuration.md (new)
- test/config.test.ts (new)
- test/stream-manager.test.ts (new)

## Testing

- Config parsing: valid, each class of invalid input, env interpolation, secret redaction.
- Sharding: 0, 1, 5, 6, 11 contracts.
- Manager test with two `FakeRpc`-backed streams: both index, one failing stream does not stop the other, shutdown is clean.

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **High** (200 points when run in the Stellar Wave Program)
