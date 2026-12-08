---
title: "feat(cli): add `export` command for NDJSON and CSV"
complexity: medium
labels: [help wanted, area: cli, complexity: medium]
---

## Description

Analysts want to load history into other tools. `query` caps at 1000 events and prints one JSON document, which does not scale to millions of rows.

## Requirements

- [ ] `eventkeeper export --format ndjson|csv [--contract ...] [--topic0 ...] [--from-ledger ...] [--to-ledger ...] [--out file]`.
- [ ] Streams: constant memory regardless of result size (use keyset pagination internally, page size 1000).
- [ ] Writes to stdout by default; `--out` writes to a file and refuses to overwrite unless `--force`.
- [ ] NDJSON: one `IndexedEvent` per line. CSV: header row, RFC 4180 quoting, columns `id,ledger,ledgerClosedAt,contractId,txHash,topic0,decodedValue(JSON),value(base64)`.
- [ ] Exit code 0 on success, non-zero on write errors; handles EPIPE (e.g. `| head`) quietly.

## Suggested approach

- Write an async generator `iterateEvents(store, query)` in `src/export.ts` that loops over `nextCursor`.
- Implement CSV escaping yourself in a small, tested function.

## Files likely involved

- src/export.ts (new)
- `src/cli-args.ts`
- `src/cli.ts`
- test/export.test.ts (new)
- `README.md`

## Testing

- Generator walks multiple pages (use a small page size via a parameter).
- CSV edge cases: commas, quotes, newlines, unicode.
- Overwrite protection.

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **Medium** (150 points when run in the Stellar Wave Program)
