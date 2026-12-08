# Contributing to soroban-eventkeeper

Thanks for helping. This guide is short on purpose.

## Setup

```bash
git clone https://github.com/OWNER/soroban-eventkeeper.git
cd soroban-eventkeeper
npm ci
npm run check   # typecheck + lint + format check + tests
```

You need Node.js 22.12 or newer. No network access or Stellar account is needed to run the tests.

## Workflow

1. **Find or open an issue.** Comment to say you are taking it and wait to be assigned before you
   start. For large changes, describe your approach in the issue first.
2. **Fork, branch, commit.** Use [Conventional Commits](https://www.conventionalcommits.org/)
   (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
3. **Keep the PR focused** on the issue. Unrelated refactors belong in a separate PR.
4. **Run `npm run check`** and make sure it passes before opening the PR.
5. **Open the PR** using the template and link the issue (`Closes #123`).

## What a good PR includes

- Tests for new behaviour and for the bug you fixed (a test that fails without your change).
- Updated docs: README for user-visible changes, `docs/ARCHITECTURE.md` for design changes.
- A `CHANGELOG.md` entry under **Unreleased**.
- Types that pass under `strict` mode. No `any` unless justified in a comment.

## Code guidelines

- Prefer small pure functions that are easy to test. Put I/O at the edges.
- New storage backends must implement `EventStore` and be added to the shared `describe.each` in
  `test/store.test.ts`.
- Anything that talks to Stellar RPC goes through `RpcSource` so it can be faked in tests.
- Never put untrusted input into SQL strings. Use bound parameters.
- Do not log secrets (API tokens, RPC headers).

## AI-assisted contributions

Using an AI assistant is fine, but you are responsible for the result. Submit code you have read,
run and understand, with tests you have seen fail and then pass. Untested or unexplained generated
changes will be closed without review.

## Reviews

The maintainer aims to respond within 2 business days. If an assigned issue has had no activity for
7 days, it may be reassigned.

## Reporting bugs and security issues

Open a bug report using the issue template. For security problems, follow [SECURITY.md](SECURITY.md)
instead of opening a public issue.

## Code of conduct

By participating you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
