---
title: "feat(sink): deliver new events to a webhook with HMAC signature and retries"
complexity: medium
labels: [help wanted, area: sink, complexity: medium]
---

## Description

Many consumers want to be told about new events rather than poll `/events`. A webhook sink is the simplest push mechanism and works with serverless backends.

## Requirements

- [ ] New `WebhookSink` that, after each committed batch, POSTs `{ events: IndexedEvent[] }` as JSON to a configured URL.
- [ ] Header `X-Eventkeeper-Signature: sha256=<hex>` is an HMAC-SHA256 of the raw body using a shared secret; document how receivers verify it (constant-time compare).
- [ ] Retries with exponential backoff on network errors and 5xx/429; 4xx other than 429 are not retried.
- [ ] Delivery failures never block or crash indexing: undelivered batches are recorded in a `webhook_outbox` table and retried on the next poll.
- [ ] CLI flags: `--webhook-url`, `EVENTKEEPER_WEBHOOK_SECRET`. The URL must be `https` unless the host is localhost.

## Suggested approach

- Add an `onBatch` hook to `IndexerOptions` called after `store.commit`, and build the sink on top of it.
- Use the global `fetch` with an `AbortSignal.timeout`.

## Files likely involved

- src/sink/webhook.ts (new)
- `src/indexer.ts`
- `src/store/sqlite.ts`
- `src/cli-args.ts`
- docs/webhooks.md (new)
- test/webhook.test.ts (new)

## Testing

- Local HTTP server in tests: signature verifies, retry on 503 then success, no retry on 400, outbox row created when the endpoint is down and drained when it recovers.

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **Medium** (150 points when run in the Stellar Wave Program)
