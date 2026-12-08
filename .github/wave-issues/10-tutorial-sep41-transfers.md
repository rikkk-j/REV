---
title: "docs: tutorial for indexing SEP-41 token transfers on testnet"
complexity: medium
labels: [help wanted, area: docs, complexity: medium]
---

## Description

New users need a concrete, working walkthrough more than an API reference. SEP-41 token `transfer` events are the most common use case.

## Requirements

- [ ] Add `docs/tutorials/sep41-transfers.md` that takes a reader from zero to a running indexer and a query for transfers to one address on testnet.
- [ ] Covers: choosing a token contract on testnet, the SEP-41 event shape (`topics: ["transfer", from, to, asset]`, data: amount), the right `--topic` filter, running the indexer, querying with curl, and interpreting `decodedValue`.
- [ ] Every command is copy-pasteable and was actually run by the author; paste real (trimmed) output.
- [ ] States clearly what is testnet-only and which RPC version was used.
- [ ] Linked from the README. Includes a short troubleshooting section (empty results, gap warnings).

## Suggested approach

- Check the current SEP-41 text and the Stellar docs on events so the shape you document is accurate; link to both.
- If you find the tool misbehaving, open a bug issue rather than hiding it in the tutorial.

## Files likely involved

- docs/tutorials/sep41-transfers.md (new)
- `README.md`

## Testing

- Reviewer will follow the tutorial from a clean clone; it must work as written.

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **Medium** (150 points when run in the Stellar Wave Program)
