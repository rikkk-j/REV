---
title: "feat(client): typed TypeScript client for the REST API with async-iterator pagination"
complexity: medium
labels: [help wanted, area: client, complexity: medium]
---

## Description

Frontends and services that consume the API all rewrite `fetch` calls, pagination loops and error handling.

## Requirements

- [ ] New entry point `soroban-eventkeeper/client` exporting `EventkeeperClient`.
- [ ] `new EventkeeperClient({ baseUrl, token?, fetch? })` with methods `health()`, `getEvents(query)`, `gaps(stream?)` and `iterateEvents(query)` (an `AsyncGenerator<IndexedEvent>` that follows `nextCursor` until exhausted).
- [ ] Throws a typed `EventkeeperError` with `status` and server message on non-2xx responses.
- [ ] Uses the global `fetch`; the `fetch` option exists for testing and custom agents. No runtime dependencies.
- [ ] Types are shared with the server (`IndexedEvent`, `EventQuery`) and exported.
- [ ] `package.json` `exports` map updated; the client works in Node 22 and modern browsers (no `node:` imports).

## Suggested approach

- Serialise the query with `URLSearchParams`, skipping `undefined`.
- Make `iterateEvents` abortable via an optional `AbortSignal`.

## Files likely involved

- src/client.ts (new)
- package.json (exports)
- test/client.test.ts (new)
- `README.md`

## Testing

- Run the real API on port 0 in tests and use the client against it: single page, multi page iteration, 400 error mapping, bearer token, abort.

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **Medium** (150 points when run in the Stellar Wave Program)
