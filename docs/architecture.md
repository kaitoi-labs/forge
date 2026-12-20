# Architecture

Kaitoi Forge keeps user-facing CLI concerns separate from native project generation.

The CLI package owns terminal parsing and display, the code API and the agent skill. The core package owns build intent, cache keys, config normalization, and orchestration. Platform packages own native build details and devices (simulators, emulators). Template packages render deterministic Capacitor projects. The shared package holds types, errors, logging and process helpers.

This structure keeps future targets such as Tauri desktop, PWA export, cloud builds, signing, and app store submission additive.

## Packaging

Only `packages/cli` is published, as `@kaitoi/forge`. The other workspace packages are private: tsdown compiles them into the CLI's `dist/`, and their third-party dependencies are listed in the CLI's `package.json`. The type declarations are bundled the same way, so consumers never need the private workspace packages.

- `dist/bin.js`: the `forge` and `kaitoi-forge` commands.
- `dist/index.js`: the code API (`build`, `preview`, `exportProject`, `doctor`, `resolveConfig`, `defineConfig`).
- `dist/define-config.js`: `defineConfig` alone, with no dependencies. The config loader resolves both `@kaitoi/forge` and legacy `kaitoi-forge` config imports to it, so configs load even where the package isn't installed.
- `skills/kaitoi-forge/`: the agent skill, copied into a project's (or with `--global`, the home folder's) `.claude/skills` and `.agents/skills` by `forge skill install`.

`tsc -b` type-checks the internal packages; the CLI is type-checked separately and only tsdown writes its `dist/`.

## Build Flow

1. Load and validate `forge.config.ts`.
2. Hash the input, the icon and splash files, and the local files the HTML references.
3. Create or reuse a cached Capacitor project (the three most recent are kept). The platforms aren't part of the key: iOS and Android share one project, and a build adds whichever platform is missing.
4. Copy the exported web app and its referenced local files into `www`.
5. Render `capacitor.config.json`. JSON, not TypeScript: the Capacitor CLI can only read a `.ts` config when TypeScript is installed in the generated project.
6. Install required Capacitor and plugin dependencies, with the package manager Forge was run with.
7. Add requested platforms.
8. Run `cap sync`.
9. Generate native assets.
10. Build native artifacts unless skipped.

## HTML Packaging

Forge copies multi-file static apps directly. Single-file HTML exports are written to `www/index.html`, along with any local files they reference by relative path.

HTML is edited by splicing the original source at offsets reported by parse5, never by re-serializing it, so formatting, entities and inline scripts survive byte for byte. Forge adds a viewport tag if needed, a small style block (no inline scripts, so it stays CSP-safe), and safe-area padding only for pages that don't already lay themselves out around the notch.

## Native Capabilities

The config exposes a capability map instead of raw plugin installation instructions. Today this maps to Capacitor plugins. Later it can map to generated bridges or Kaitoi-specific native capability descriptors.

## Preview

`forge preview` builds one platform, then hands the app to a device. On iOS it picks a simulator through `simctl` (a booted iPhone first, then a stock iPhone on the newest runtime), boots it, installs, launches and takes a screenshot. On Android it finds the SDK, picks a connected device or starts an AVD, waits for `sys.boot_completed`, installs with `adb`, launches the main activity and captures the screen. A device Forge started is stopped again with `--shutdown`.

## Machine-Readable Output

Every command takes `--json`. The command prints one result object on stdout, and errors become `{ ok: false, error: { code, message, suggestion } }` with exit status 1. In this mode the logger is silent and subprocess output, when shown, goes to stderr, so stdout stays parseable. Errors carry a `code` from `ForgeError`; the skill's troubleshooting reference lists them.
