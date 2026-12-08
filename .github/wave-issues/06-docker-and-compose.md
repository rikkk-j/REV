---
title: "feat(ops): add Dockerfile and docker-compose example"
complexity: medium
labels: [help wanted, area: ops, complexity: medium]
---

## Description

Self-hosting is the whole point of the project, but there is no container image. Operators should be able to run an indexer and its API with one command and persist the database on a volume.

## Requirements

- [ ] Multi-stage `Dockerfile` (build with `npm ci && npm run build`, run on `node:22-slim`), non-root user, no dev dependencies in the final image.
- [ ] `docker-compose.yml` with a named volume for the SQLite file, environment-based config (`EVENTKEEPER_RPC_URL`, `EVENTKEEPER_DB`, `EVENTKEEPER_API_TOKEN`) and a healthcheck calling `/health`.
- [ ] API binds to `0.0.0.0` inside the container but the compose file publishes it on `127.0.0.1` only by default.
- [ ] `.dockerignore` keeps the context small.
- [ ] README gets a "Run with Docker" section with copy-pasteable commands.
- [ ] CI builds the image (no push) on pull requests.

## Suggested approach

- Use `--host 0.0.0.0 --serve 8080` as the default CMD; pass contracts via a `command:` override documented in the compose file.
- Handle SIGTERM correctly: Node must be PID 1 or use `--init` so the graceful shutdown in `cli.ts` runs.

## Files likely involved

- Dockerfile (new)
- docker-compose.yml (new)
- .dockerignore (new)
- `.github/workflows/ci.yml`
- `README.md`

## Testing

- Document how you verified: `docker compose up`, `curl /health`, `docker compose stop` exits quickly with code 0, data survives a restart.
- Include the image size in the PR description.

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **Medium** (150 points when run in the Stellar Wave Program)
