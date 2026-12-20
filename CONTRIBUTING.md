# Contributing

Thanks for helping make Kaitoi Forge better.

## Local Setup

```sh
pnpm install
pnpm build
pnpm test
```

## Pull Requests

- Keep changes scoped and documented.
- Add tests for config parsing, path handling, build generation, or platform behavior when those surfaces change.
- Prefer small packages with clear ownership over cross-cutting abstractions.
- Avoid new runtime dependencies unless they remove meaningful complexity.

## Packages

Only `packages/cli` is published, as `@kaitoi/forge`. The other packages are private and compiled into it, so a new third-party dependency of any of them also goes in `packages/cli/package.json`. See [docs/architecture.md](docs/architecture.md#packaging).

The agent skill lives in `packages/cli/skills/kaitoi-forge/`. Update it when a command, flag, error code or default changes: agents follow it literally.

## Releasing

1. Update the version in `packages/cli/package.json` and move the `Unreleased` notes in `CHANGELOG.md` under it.
2. Run `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
3. Run `pnpm --filter @kaitoi/forge pack --pack-destination <dir>` and check the tarball: `dist/`, `skills/`, `README.md`, `LICENSE` and `package.json`, without imports of private workspace packages. `node scripts/package-smoke-test.mjs <dir>` installs it with npm and checks the CLI, the skill install, the code API and the README links; CI runs it on Linux, macOS and Windows.
4. Publish with `pnpm --filter @kaitoi/forge publish`.

## Release Style

This project follows semantic versioning:

- Patch: bug fixes and documentation corrections
- Minor: backward-compatible features
- Major: breaking config, CLI, or package API changes
