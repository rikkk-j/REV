---
title: "feat(decode): name event fields using the contract spec"
complexity: high
labels: [help wanted, area: decode, complexity: high]
---

## Description

Decoded values are positional: a `transfer` event's data is just `"1000"`, and for events with map or tuple data you must know the contract's layout. Soroban contracts embed their interface (the contract spec) in their Wasm, including event definitions (`ScSpecEventV0`: name, topic and data fields with types). Using it would make output self-describing.

## Requirements

- [ ] Add an optional `SpecResolver` abstraction: `getEventSpecs(contractId): Promise<EventSpec[] | null>`.
- [ ] A first implementation that loads specs from a local JSON file or from a contract's Wasm via RPC (`getLedgerEntries` for the contract code), caching results in the store.
- [ ] When a spec matches an event (by `topic0` name and shape), add `named: { name, topics: Record<string, unknown>, data: Record<string, unknown> | unknown }` to the API output; events without a spec are unchanged.
- [ ] Spec resolution failures never break indexing; they are logged once per contract and retried with backoff.
- [ ] Raw XDR and the positional decoded fields remain unchanged (backwards compatible).
- [ ] Documented with an example using a contract that declares events with `#[contractevent]`.

## Suggested approach

- Study `@stellar/stellar-sdk`'s `contract.Spec` helpers and `xdr.ScSpecEntry` before designing; prefer using them over writing a parser.
- Compute `named` at read time (API) rather than at write time if you want to avoid re-indexing when a spec appears later; explain your choice in the PR.

## Files likely involved

- src/spec.ts (new)
- `src/types.ts`
- `src/api.ts`
- `src/store/*.ts`
- docs/spec-decoding.md (new)
- test/spec.test.ts (new)

## Testing

- Fixtures with a real spec (include the base64 spec entries in the test).
- Match/no-match, multiple events with the same name, resolver failure, caching.

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **High** (200 points when run in the Stellar Wave Program)
