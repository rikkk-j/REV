---
title: "feat(core): filter events by decoded topic1..topic3"
complexity: medium
labels: [help wanted, area: store, area: api, complexity: medium]
---

## Description

Today only the first topic (`topic0`, usually the event name) is queryable. The most common real question is "all `transfer` events to address X", where X is in `topic2`. Without an index on later topics this requires scanning every event.

## Requirements

- [ ] `EventQuery` gains `topic1`, `topic2`, `topic3` (decoded string values, same semantics as `topic0`).
- [ ] `GET /events?topic0=transfer&topic2=G...` works; so does `eventkeeper query --topic2 G...`.
- [ ] `SqliteStore` stores `topic1`..`topic3` in indexed columns and migrates existing databases without data loss (a `schema_version` table and a forward-only migration).
- [ ] `MemoryStore` supports the same filters.
- [ ] Non-string decoded topics (numbers, objects) are stored as NULL and simply never match.

## Suggested approach

- Introduce a tiny migration runner in `src/store/migrations.ts`: ordered list of `{ version, sql }`, applied in a transaction at `init()`.
- Move the current schema into migration 1 and add migration 2 for the new columns plus indexes `(contract_id, topic0, topic2)`.
- Extend `matchesQuery` in `src/query.ts` and the SQL builder in `sqlite.ts`.

## Files likely involved

- `src/types.ts`
- `src/query.ts`
- `src/store/sqlite.ts`
- src/store/migrations.ts (new)
- `src/api.ts`
- `src/cli-args.ts`
- `docs/ARCHITECTURE.md`

## Testing

- Shared store tests for each new filter and for combinations.
- Migration test: create a v1 database file, open with the new code, assert old rows are queryable by the new columns after a backfill step.
- API and CLI parsing tests.

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **Medium** (150 points when run in the Stellar Wave Program)
