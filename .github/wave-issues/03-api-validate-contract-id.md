---
title: "fix(api): reject malformed contractId query parameters"
complexity: trivial
labels: [good first issue, area: api, bug, complexity: trivial]
---

## Description

`GET /events?contractId=garbage` silently returns an empty list. A typo in a contract id looks identical to a contract with no events, which is confusing.

## Requirements

- [ ] `contractId` must be a valid contract strkey (`StrKey.isValidContract` from `@stellar/stellar-sdk`); otherwise respond 400 with a message naming the parameter.
- [ ] The same validation applies to the CLI `query --contract` flag and to `--contract` for `run`.
- [ ] Valid ids behave exactly as before.

## Suggested approach

- Add `isValidContractId` to `src/filters.ts` and call it from `parseEventQuery` and `parseCli`.
- Reuse one error message format across API and CLI.

## Files likely involved

- `src/filters.ts`
- `src/api.ts`
- `src/cli-args.ts`
- `test/api.test.ts`
- `test/cli-args.test.ts`
- `test/filters.test.ts`

## Testing

- Tests: valid id, wrong prefix (`G...`), wrong length, bad checksum, empty string.
- Existing tests still pass (they use `contractAddress()` from `test/helpers.ts`).

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **Trivial** (100 points when run in the Stellar Wave Program)
