# kaitoi-forge

`kaitoi-forge` packages self-contained exported HTML applications into native iOS and Android apps using Capacitor.

It is designed for static HTML/CSS/JS exports, offline-first apps, and future native capability mapping without forcing users into a web framework.

## Features

- Local HTML/CSS/JS bundled into native app packages
- iOS and Android generation through Capacitor
- Interactive and non-interactive CLI
- Type-safe `forge.config.ts`
- Offline builds with deterministic project generation and hashing
- Native plugin capability map for camera, filesystem, notifications, haptics, share, and biometrics
- Environment diagnostics with `forge doctor --json`
- Exportable native projects for handoff or CI

## Install

After publishing:

```sh
pnpm add -D kaitoi-forge
```

Before publishing, test this repo locally:

```sh
git clone https://github.com/kaitoi/kaitoi-forge.git
cd kaitoi-forge
pnpm install
pnpm build
```

Then, from an exported app folder, run Forge through this repo:

```sh
pnpm --dir /path/to/kaitoi-forge forge --cwd "$PWD" build ./index.html \
  --app-name "My Kaitoi App" \
  --display-name "My App" \
  --app-id io.example.mykaitoiapp \
  --icon ./icon.svg \
  --platform ios \
  --platform android \
  --skip-native-build
```

## Quick Start

If you already have a Kaitoi export:

```sh
pnpm forge build ./dist/index.html \
  --app-name "My Kaitoi App" \
  --display-name "Kaitoi" \
  --app-id io.example.mykaitoiapp \
  --icon ./assets/icon.png \
  --theme light \
  --platform ios \
  --platform android \
  --skip-native-build
```

Forge packages the HTML/CSS/JS locally into the native app bundle. The generated app does not need remote hosting to run.

`--splash` is optional. If you pass an icon but no splash image, Forge automatically creates a native splash screen from the icon and full app name. The splash background is sampled from the icon background so startup feels intentional instead of flashing through unrelated colors.

For a repeatable project, create a config file:

```sh
pnpm forge init
pnpm forge build --skip-native-build
```

`--skip-native-build` generates and syncs the native projects without compiling APK/AAB/IPA artifacts. Remove it when your Android/iOS toolchains are installed.

## What Gets Generated

Forge creates a temporary Capacitor project under your configured output directory:

```text
build/
  .forge-cache/<hash>/capacitor/
    ios/
    android/
    www/
  metadata/
    last-project.txt
```

The `www/` directory contains your HTML/CSS/JS and local assets. The native apps load from the bundled files, not from remote hosting.

To find the most recent generated project:

```sh
cat build/metadata/last-project.txt
```

Open iOS:

```sh
open "$(cat build/metadata/last-project.txt)/ios/App/App.xcworkspace"
```

Open Android:

```sh
open "$(cat build/metadata/last-project.txt)/android"
```

## Where Commands Run

Run Forge in the folder that owns your exported HTML file or `forge.config.ts`.

By default, all relative paths are resolved from the current working directory:

```sh
cd my-kaitoi-export
pnpm forge build ./dist/index.html --app-name "My App" --icon ./icon.png
```

You can also run Forge from somewhere else by passing `--cwd`:

```sh
pnpm forge --cwd ./my-kaitoi-export build ./dist/index.html --app-name "My App" --icon ./icon.png
```

The native project is generated under the configured output directory, usually `./build`. Cached builds live in `./build/.forge-cache`; exported native projects live in `./build/native-project`.

## Configuration

```ts
import { defineConfig } from "kaitoi-forge";

export default defineConfig({
  appId: "io.kaitoi.app",
  appName: "My App",
  appDisplayName: "My App",
  theme: "system",
  input: "./dist/index.html",
  output: "./build",
  platforms: ["ios", "android"],
  assets: {
    icon: "./assets/icon.png",
    splash: "./assets/splash.png"
  },
  capacitor: {
    backgroundColor: "#000000",
    allowNavigation: []
  },
  plugins: {
    camera: true,
    filesystem: true
  }
});
```

## Commands

```sh
forge init
forge build ./dist/index.html --app-name "My App" --display-name "My App" --icon ./assets/icon.png --platform ios --platform android
forge dev
forge doctor
forge export
```

### Build Flags

- `--app-name`: full product name used in native metadata and generated splash text.
- `--display-name`: shorter home-screen label, useful when the full name would truncate.
- `--app-id`: native bundle/application ID, for example `io.kaitoi.myapp`.
- `--icon`: PNG or SVG source icon. Forge generates platform icon assets from it.
- `--splash`: optional PNG or SVG splash source. If omitted, Forge generates one from the icon and app name.
- `--theme`: `system`, `light`, or `dark`.
- `--platform`: `ios` or `android`. Can be repeated.
- `--platforms`: comma-separated shorthand, for example `ios,android`.
- `--skip-native-build`: generate and sync native projects without compiling final native artifacts.
- `--clean`: clear the Forge cache before building.

## Doctor

Run doctor before your first native build:

```sh
pnpm forge doctor
```

It checks Node.js, pnpm, Java, Android SDK, Android Debug Bridge, Android Studio, Xcode, CocoaPods, and Capacitor availability. For CI or scripts:

```sh
pnpm forge doctor --json
```

## Example

Run the included Kaitoi-style example from this repo:

```sh
pnpm forge --cwd examples/kaitoi-export build index.html \
  --app-name "Kaitoi Travel Cards" \
  --display-name "Travel" \
  --app-id io.kaitoi.travelcards \
  --icon icon.svg \
  --platform ios \
  --platform android \
  --skip-native-build \
  --clean
```

Then open the generated native project from `examples/kaitoi-export/build/metadata/last-project.txt`.

## Architecture

Forge is a pnpm monorepo:

- `packages/cli`: Commander-based CLI and terminal UX
- `packages/core`: config loading, build pipeline, export/dev/doctor orchestration
- `packages/templates`: deterministic Capacitor project generation
- `packages/platform-ios`: iOS-specific actions
- `packages/platform-android`: Android-specific actions
- `packages/shared`: schemas, types, process, filesystem, hashing, logging

The split is intentional: adding Tauri, PWA, OTA, cloud build, signing, or store submission later should mean adding focused packages instead of rewriting the CLI.

## Development

```sh
pnpm install
pnpm build
pnpm test
pnpm typecheck
```

Before opening a pull request or publishing a release, run the full verification set:

```sh
pnpm typecheck
pnpm test
pnpm lint
pnpm build
pnpm forge doctor --json
```

## License

MIT
