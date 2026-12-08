# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project follows
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0]

### Added

- `Indexer` that pulls Soroban contract events from Stellar RPC with checkpoint/resume,
  retry with exponential backoff, and graceful shutdown.
- Gap detection: ledger ranges that fell out of RPC retention are recorded and exposed.
- `SqliteStore` (Node built-in `node:sqlite`) and `MemoryStore` behind a common `EventStore` interface.
- Raw base64 XDR plus JSON-safe decoded topics and values for every event.
- Read-only REST API (`/health`, `/events`, `/gaps`) with optional bearer-token auth.
- `eventkeeper` CLI with `run`, `query` and `gaps` commands.
- Pluggable `RpcSource` for transports and test doubles.
- Test suite, CI, contribution guide and architecture notes.
