---
title: "feat(store): PostgreSQL EventStore with migrations"
complexity: high
labels: [help wanted, area: store, complexity: high]
---

## Description

SQLite is great for one process, but production deployments want a shared, managed database and concurrent readers. The `EventStore` interface was designed so a second backend is a drop-in.

## Requirements

- [ ] `PostgresStore` implementing `EventStore`, selected by `--db postgres://...` (and `EVENTKEEPER_DB`).
- [ ] Uses `pg` as an optional peer dependency: the package must still install and run without it when SQLite is used, and a clear error is thrown if a Postgres URL is given and `pg` is missing.
- [ ] `commit` is a single transaction (events + checkpoint) with `INSERT ... ON CONFLICT (id) DO NOTHING` and returns the number of newly inserted rows.
- [ ] Same schema semantics as SQLite: `events`, `checkpoints`, `gaps`, with indexes on `(contract_id, id)`, `ledger`, `(topic0, id)`; JSON columns use `jsonb`.
- [ ] Versioned migrations (forward-only) applied on `init()` under an advisory lock so two instances starting at once are safe.
- [ ] The shared store test suite in `test/store.test.ts` runs against Postgres too, skipped automatically when `TEST_DATABASE_URL` is not set.
- [ ] CI runs the Postgres suite using a `postgres:16` service container.
- [ ] Docs: connection string format, required privileges, a note on pool size.

## Suggested approach

- Reuse the migration runner if the `query-filter-by-topic1-3` issue has landed; otherwise write a minimal one and note it in the PR.
- Use a small pool (default 5) and always release clients in `finally`.
- Make `query` produce the same ordering and `nextCursor` semantics as SQLite (keyset on `id`).

## Files likely involved

- src/store/postgres.ts (new)
- src/store/factory.ts (new)
- `src/cli.ts`
- `test/store.test.ts`
- `.github/workflows/ci.yml`
- docs/storage.md (new)

## Testing

- Full shared suite against a real Postgres.
- Concurrency test: two `commit` calls with overlapping events never double-insert and never throw.
- Missing-`pg` error path.

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **High** (200 points when run in the Stellar Wave Program)
