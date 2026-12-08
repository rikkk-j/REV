---
title: "ci: nightly smoke test against public testnet RPC"
complexity: medium
labels: [help wanted, area: ci, complexity: medium]
---

## Description

Everything is tested against fakes. We need an early warning when Stellar RPC or the SDK changes behaviour in a way that breaks us, and a place to record what we have verified live.

## Requirements

- [ ] Add `.github/workflows/testnet-smoke.yml` running nightly and on `workflow_dispatch`.
- [ ] It runs a script (`scripts/testnet-smoke.mjs`) that: calls `getHealth`, indexes the last ~500 ledgers for the native XLM Stellar Asset Contract `transfer` events using `Indexer` + `MemoryStore`, and asserts that it received >= 1 event, that every event has a decodable first topic, that the checkpoint ledger >= the starting ledger, and that re-running inserts 0 new events.
- [ ] Failure of this job does not block PRs (it is not a required check) but opens or updates a single tracking issue.
- [ ] Script prints the RPC `latestLedger`/`oldestLedger` and the three assumptions from `docs/ARCHITECTURE.md` as pass/fail lines, so results can be pasted into the docs.
- [ ] Uses a configurable `RPC_URL` env var, default `https://soroban-testnet.stellar.org`.

## Suggested approach

- Look up the testnet XLM SAC contract id from the Stellar docs or the `stellar contract id asset` command and hard-code it with a comment citing the source.
- Keep the script dependency-free beyond what the project already uses.

## Files likely involved

- .github/workflows/testnet-smoke.yml (new)
- scripts/testnet-smoke.mjs (new)
- `docs/ARCHITECTURE.md`

## Testing

- Link a successful workflow run in the PR description and paste the script output.

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **Medium** (150 points when run in the Stellar Wave Program)
