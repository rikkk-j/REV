---
title: "feat(api): Server-Sent Events endpoint GET /events/stream"
complexity: high
labels: [help wanted, area: api, complexity: high]
---

## Description

Dashboards and bots want live updates without polling. SSE needs no extra protocol or dependency and works through most proxies.

## Requirements

- [ ] `GET /events/stream?contractId=&topic0=&type=` keeps the connection open and sends each newly committed matching event as an SSE message (`id: <event id>`, `event: event`, `data: <JSON>`).
- [ ] Supports resume: the standard `Last-Event-ID` header (and `?after=`) replays events after that id from the store first, then continues live, with no gaps and no duplicates.
- [ ] Heartbeat comment line every 15 seconds so proxies do not close idle connections.
- [ ] Backpressure: a slow client is disconnected if its buffer exceeds a configurable limit, rather than growing memory.
- [ ] Max concurrent streams configurable (default 100); excess requests get 503.
- [ ] Clean shutdown closes all streams. Honours the bearer token.
- [ ] Implemented with an in-process `EventBus` that the `Indexer` publishes to after each commit (new optional `onBatch` hook).

## Suggested approach

- Replay-then-live needs care to avoid a race: subscribe to the bus first, buffer, replay from the store, then flush the buffer deduplicating by id.
- Write the SSE formatter as a pure function with its own tests.

## Files likely involved

- src/event-bus.ts (new)
- src/sse.ts (new)
- `src/indexer.ts`
- `src/api.ts`
- `src/cli.ts`
- test/sse.test.ts (new)
- `README.md`

## Testing

- Live delivery, filtering, resume with `Last-Event-ID`, no duplicate/missing events across the replay/live boundary, heartbeat (use fake timers), slow-client disconnect, concurrency limit, shutdown.

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **High** (200 points when run in the Stellar Wave Program)
