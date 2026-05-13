# Contributing

Thanks for helping make `kaitoi-forge` better.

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

## Release Style

This project follows semantic versioning:

- Patch: bug fixes and documentation corrections
- Minor: backward-compatible features
- Major: breaking config, CLI, or package API changes
