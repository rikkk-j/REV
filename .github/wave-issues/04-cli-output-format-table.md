---
title: "feat(cli): add --format table|json to query and gaps"
complexity: trivial
labels: [good first issue, area: cli, complexity: trivial]
---

## Description

`query` and `gaps` always print pretty JSON, which is hard to skim in a terminal.

## Requirements

- [ ] `--format json` (default) keeps today's output byte for byte.
- [ ] `--format table` prints an aligned plain-text table: for events `ledger`, `contract` (shortened to first 6 + last 4 chars), `topic0`, `value`; for gaps `stream`, `from`, `to`, `detected`.
- [ ] Invalid format values fail with a clear error.
- [ ] No new runtime dependencies.

## Suggested approach

- Add a small `formatTable(rows, columns)` helper in `src/format.ts` with unit tests; keep `cli.ts` thin.
- Truncate long values with an ellipsis and document the column widths.

## Files likely involved

- src/format.ts (new)
- `src/cli-args.ts`
- `src/cli.ts`
- test/format.test.ts (new)
- `test/cli-args.test.ts`

## Testing

- Table helper tests: alignment, truncation, empty input, unicode.
- `parseCli` accepts and validates `--format`.

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **Trivial** (100 points when run in the Stellar Wave Program)
