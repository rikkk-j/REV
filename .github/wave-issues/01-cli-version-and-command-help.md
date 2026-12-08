---
title: "feat(cli): add --version and per-command --help"
complexity: trivial
labels: [good first issue, area: cli, complexity: trivial]
---

## Description

`eventkeeper help` prints one big usage block, and there is no way to print the installed version. Users filing bug reports cannot easily tell us which version they run, and `eventkeeper run --help` currently errors because `--help` is not a known flag.

## Requirements

- [ ] `eventkeeper --version` and `eventkeeper -v` print the version from `package.json` and exit 0.
- [ ] `eventkeeper <command> --help` prints usage for that command only (flags, defaults, one example) and exits 0.
- [ ] Unknown flags still fail with a clear message.
- [ ] `parseCli` stays a pure function: no `process.exit` or file reads inside it.

## Suggested approach

- Add `{ command: "version" }` and per-command help text to `src/cli-args.ts`.
- Read the version once in `src/cli.ts` (e.g. `createRequire(import.meta.url)("../package.json")`) and pass it in.
- Keep help strings as constants so tests can assert on them.

## Files likely involved

- `src/cli-args.ts`
- `src/cli.ts`
- `test/cli-args.test.ts`
- README.md (CLI section)

## Testing

- Unit tests for `parseCli(["--version"])`, `parseCli(["run", "--help"])` and an unknown command.
- Manual: `npm run build && node dist/cli.js --version`.

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **Trivial** (100 points when run in the Stellar Wave Program)
