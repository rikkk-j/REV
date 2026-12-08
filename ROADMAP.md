# Roadmap

Direction, not promises. Each item links to an issue once it is scoped.

## Now (0.1.x): make it trustworthy

- Verify behaviour against live testnet RPC and document the results
  (see "Assumptions worth verifying" in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)).
- Nightly testnet smoke test in CI.
- Docker image and compose file for self-hosting.
- Better API validation and a published OpenAPI spec.

## Next (0.2): make it useful

- Filter by decoded `topic1`..`topic3` (e.g. "all transfers to this address").
- Multiple streams from one config file; sharding past the 5-contract RPC filter limit.
- Prometheus metrics (indexer lag, events indexed, RPC errors, gap count).
- `export` command (NDJSON/CSV) and a typed TypeScript client.

## Later (0.3+): make it scale

- PostgreSQL store.
- Webhook and Server-Sent Events delivery for new events.
- Multi-RPC failover and gap repair from a secondary RPC with longer retention.
- Contract-spec-aware decoding so event fields have names, not positions.

## Out of scope

- Indexing ledger entries, transactions or operations. This project is about Soroban **events**.
- Hosting a public service. eventkeeper is software you run yourself.
