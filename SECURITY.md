# Security Policy

## Supported versions

Only the latest released version receives security fixes while the project is pre-1.0.

## Reporting a vulnerability

**Please do not open a public issue for security problems.**

Use GitHub's private vulnerability reporting: open the repository's **Security** tab and choose
**Report a vulnerability**. Include:

- what you found and the impact you expect,
- steps or a proof of concept to reproduce it,
- the version or commit you tested.

You can expect an acknowledgement within 3 business days and a status update within 10 business
days. We will credit you in the release notes unless you prefer otherwise.

## Scope notes

- The REST API is read-only and intended for localhost or a trusted network. It ships with optional
  bearer-token auth but no TLS or rate limiting; run it behind a reverse proxy if exposed.
- Events are public blockchain data. Treat decoded values as untrusted input in any downstream app.
- Reports about the Stellar network, Stellar RPC, or `@stellar/stellar-sdk` themselves belong with
  their maintainers.
