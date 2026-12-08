---
title: "docs(api): publish an OpenAPI 3.1 spec and validate it in CI"
complexity: medium
labels: [help wanted, area: api, area: docs, complexity: medium]
---

## Description

API consumers (and code generators) need a machine-readable contract. The REST API is small but its pagination and error shapes should be formally documented.

## Requirements

- [ ] Add `docs/openapi.yaml` describing `/health`, `/events`, `/gaps` (and any routes added since), query parameters with constraints, response schemas for `IndexedEvent`, `EventPage`, `Gap` and the `{ error }` shape, bearer-token security scheme, and examples.
- [ ] A test (not just CI lint) fails if the spec and the server drift: e.g. start the API on port 0, call each route and validate the JSON against the spec's schemas.
- [ ] CI job validates the spec with a standard linter (Redocly or Spectral) using `npx` (no new runtime dependency).
- [ ] README links to the spec.

## Suggested approach

- Keep the schema definitions in the YAML as the single source of truth and load them in the test with the `yaml` package as a devDependency.
- Use a minimal JSON Schema validator as a devDependency (e.g. `ajv`).

## Files likely involved

- docs/openapi.yaml (new)
- test/openapi.test.ts (new)
- `.github/workflows/ci.yml`
- package.json (devDependencies only)

## Testing

- Contract test described above. Mutating a field name in the spec must make it fail.

## Guidelines

- Comment on this issue and wait to be assigned before starting. See [CONTRIBUTING.md](../../CONTRIBUTING.md).
- `npm run check` must pass. Tests are required; see the testing notes above.
- Add a `CHANGELOG.md` entry under **Unreleased** and update docs where behaviour changes.
- Complexity: **Medium** (150 points when run in the Stellar Wave Program)
