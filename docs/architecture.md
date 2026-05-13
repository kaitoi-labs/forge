# Architecture

`kaitoi-forge` keeps user-facing CLI concerns separate from native project generation.

The CLI package owns terminal parsing and display. The core package owns build intent, cache keys, config normalization, and orchestration. Platform packages own native build details. Template packages render deterministic Capacitor projects.

This structure keeps future targets such as Tauri desktop, PWA export, cloud builds, signing, and app store submission additive.

## Build Flow

1. Load and validate `forge.config.ts`.
2. Hash the input HTML file or static directory.
3. Create or reuse a cached Capacitor project.
4. Copy the exported web app into `www`.
5. Render `capacitor.config.ts`.
6. Install required Capacitor and plugin dependencies.
7. Add requested platforms.
8. Run `cap sync`.
9. Generate native assets.
10. Build native artifacts unless skipped.

## HTML Packaging

Forge copies multi-file static apps directly. Single-file HTML exports are written to `www/index.html` with a minimal viewport/meta injection that is CSP-safe because it does not add inline scripts.

## Native Capabilities

The config exposes a capability map instead of raw plugin installation instructions. Today this maps to Capacitor plugins. Later it can map to generated bridges or Kaitoi-specific native capability descriptors.
