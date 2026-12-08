---
title: "feat(api): add GET /events/:id"
complexity: trivial
labels: [good first issue, area: api, complexity: trivial]
---

## Description

Clients that store an event id (for example from a webhook or a previous page) have to page through `/events` to look it up. A direct lookup by id is cheap because `id` is the primary key.

## Requirements

- [ ] `GET /events/<id>` returns the event JSON with status 200.
- [ ] Unknown id returns 404 with `{ "error": "not found" }`.
- [ ] An id that does not match `^\d{19}-\d{10}$` returns 400 (do not hit the store).
- [ ] Honours the bearer token like `/events`.
- [ ] Add `getEvent(id): Promise<IndexedEvent | null>` to the `EventStore` interface and implement it in both stores.

## Suggested approach

- Implement `getEvent` in `MemoryStore` and `SqliteStore` (`SELECT * FROM events WHERE id = ?`).
- Route it in `createApiServer` before the 404 fallthrough.
- Add the method to the shared store test suite so every backend is covered.

## Files likely involved

- `src/types.ts`
- `src/store/memory.ts`
- `src/store/sqlite.ts`
- `src/api.ts`
- `test/store.test.ts`
- `test/api.test.ts`

## Testing

- Store suite: found, not found.
- API tests: 200, 404, 400, 401 with token configured.

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **Trivial** (100 points when run in the Stellar Wave Program)
