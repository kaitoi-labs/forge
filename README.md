# Kaitoi Forge

Turn a web app into native iOS and Android apps. Point Forge at a built web app (a `dist` folder or a single HTML file) and it generates the Capacitor projects, icons, splash screens and native settings, compiles an iOS Simulator app and an Android APK, and can run the result on a simulator and screenshot it.

Forge is built to be used by coding agents as well as people: every command can return JSON, errors carry stable codes and a suggested fix, and the package ships an [agent skill](packages/cli/skills/kaitoi-forge/SKILL.md) that teaches agents the whole workflow.

## Install

Forge needs Node.js 22 or newer, Xcode for iOS (macOS only), and the Android SDK with JDK 17+ for Android.

### For every project

Install Forge globally, with its agent skill, so your coding agents can use it in any project:

```sh
npm install -g @kaitoi/forge
kaitoi-forge skill install --global   # copies the skill into ~/.claude/skills and ~/.agents/skills
kaitoi-forge doctor                   # checks Xcode, the Android SDK and the rest
```

This adds the `kaitoi-forge` command, and `forge` as a shorter name unless another tool called `forge` comes first on your `PATH`.

The skill goes in two folders in your home folder (`%USERPROFILE%` on Windows): `.claude/skills` for Claude Code, and `.agents/skills`, the shared folder that Codex, Gemini CLI and other agents read. OpenCode and GitHub Copilot read both. Start a new agent session to pick up the skill. To update, run the first two commands again; the skill install replaces the old copies.

### For one project

```sh
npm install -D @kaitoi/forge
```

Run `npx @kaitoi/forge <command>` to use the local install or try Forge without installing it first. The unscoped npm package `forge` belongs to a different project.

### Moving from `kaitoi-forge`

Use the same installation method as before. For a global install, run `npm uninstall -g kaitoi-forge` first so the new package can own both commands. For a project, run `npm uninstall kaitoi-forge` and then `npm install -D @kaitoi/forge`.

Update JavaScript and TypeScript imports to `@kaitoi/forge`. Forge still reads existing `forge.config.ts` files that import the old name. Run `kaitoi-forge skill install --global` again if you installed the agent skill globally.

## Quick start

```sh
npm run build                      # build your web app first; Forge packages the output
npx @kaitoi/forge preview dist --platform ios --app-name "Todo" --app-id com.example.todo --icon ./icon.png
npx @kaitoi/forge build dist --app-name "Todo" --app-id com.example.todo --icon ./icon.png
```

`preview` builds the app, runs it on an iOS simulator or Android emulator and saves a screenshot. `build` makes the deliverables: an iOS Simulator app, an Android debug APK, or with `--release` an unsigned Android App Bundle. Add the output folder (`./build` by default) to `.gitignore`.

## For coding agents

The skill teaches an agent the whole workflow. Install it for every project (see [Install](#for-every-project)), into one project, or into the folder your agent reads skills from:

```sh
npx @kaitoi/forge skill install --global   # into ~/.claude/skills and ~/.agents/skills, for every project
npx @kaitoi/forge skill install            # into .claude/skills and .agents/skills in this project
npx @kaitoi/forge skill install --dir ~/.gemini/skills   # into one other folder
```

Pass `--json` to any command for a machine-readable result on stdout (progress goes to stderr):

```sh
npx @kaitoi/forge doctor --json
npx @kaitoi/forge preview dist --platform ios --app-id com.example.todo --json
```

```json
{
  "ok": true,
  "command": "preview",
  "platform": "ios",
  "appId": "com.example.todo",
  "app": ".../Debug-iphonesimulator/App.app",
  "device": { "id": "C88B47E2-…", "name": "iPhone 17 Pro", "started": true, "stopped": false },
  "screenshot": ".../build/preview/ios.png",
  "build": { "projectDir": "…", "cacheHit": false, "warnings": [], "artifacts": [ … ] }
}
```

Failures exit with code 1 and print `{ "ok": false, "error": { "code": "INPUT_NOT_FOUND", "message": "…", "suggestion": "…" } }`. The codes are listed in the skill's [troubleshooting reference](packages/cli/skills/kaitoi-forge/references/troubleshooting.md).

The same operations are available from code:

```ts
import { build, doctor, preview } from "@kaitoi/forge";

const report = await doctor();
if (report.platforms.ios.ready) {
  const result = await preview({ input: "dist", appId: "com.example.todo", appName: "Todo", platform: "ios" });
  console.log(result.screenshot);
}
```

## Commands

| Command | What it does |
|---|---|
| `forge build [input]` | Generates the native projects and compiles them. `--skip-native-build` stops after generating, for opening in Xcode or Android Studio. |
| `forge preview [input]` | Builds, installs and launches the app on a simulator or emulator, and saves a screenshot. |
| `forge dev [input]` | Runs the app on a device and reloads it when the web app changes. |
| `forge export [input]` | Writes a standalone Capacitor project to `<output>/native-project`, optionally zipped. |
| `forge doctor` | Checks the tools each platform needs and says whether iOS and Android can build here. |
| `forge init` | Writes a `forge.config.ts`. |
| `forge skill install` | Installs the agent skill for Claude Code (`.claude/skills`) and other agents (`.agents/skills`). `forge skill path` prints where it is in the package. |

Global flags, before or after the command: `--json`, `--verbose` (show the output of every tool Forge runs), `--cwd <dir>`.

### Settings flags

`build`, `preview`, `dev` and `export` take the same settings. Without a config file the flags are the whole config; with one, they override it.

- `[input]` / `--input`: the web app, either a folder with `index.html` (default `./dist`) or a single HTML file.
- `--app-name`, `--display-name` (the short name under the home-screen icon), `--app-id` (bundle id, for example `com.example.todo`).
- `--icon`: a square PNG or SVG, ideally 1024×1024. Forge generates every icon size, and a splash screen if you don't pass `--splash`.
- `--splash`, `--splash-dark`: splash images.
- `--theme`: `system`, `light`, or `dark`.
- `--output`: output folder, default `./build`.
- `-c, --config`: a config file other than `forge.config.ts`.

`build` and `export` also take `--platform` (repeatable) or `--platforms ios,android`; `preview` and `dev` take one `--platform`.

### Build

- `--release`: Android App Bundle (unsigned) and a Release iOS Simulator app.
- `--skip-native-build`: generate and sync the native projects without compiling.
- `--clean`, `--no-incremental`: throw away or bypass the build cache.

iOS builds are for the Simulator. Device and App Store builds need a signing team: open the project in Xcode and use Product > Archive. Sign Android release bundles with your upload key in Android Studio.

### Preview

- `--platform ios|android`: defaults to the first platform in the config.
- `--device`: a simulator name or UDID, an Android serial, or an emulator (AVD) name. By default Forge reuses a running device, else boots a stock iPhone simulator on the newest iOS, or starts the first Android emulator.
- `--screenshot <path>`: default `<output>/preview/<platform>.png`.
- `--wait <seconds>`: time between launch and screenshot, default 3.
- `--shutdown`: shut the simulator or emulator down afterwards, if Forge started it.

### Dev

`forge dev` serves the app from this computer and reloads it whenever the web app or a file it references changes; a physical device must be on the same network. `--host`/`--port` set the address the device uses (default: this computer's LAN address, port 5730), `--target <id>` picks the device, `--dev-server <url>` loads the app from your own dev server instead, and `--no-live-reload` copies changes into the native project instead. With `--json`, it prints one JSON event per line.

### Doctor

Checks Node.js, the package manager, Java, the Android SDK (including its default location) and adb (on PATH or in the SDK), Xcode, and the optional Android Studio and CocoaPods. Capacitor 8 iOS projects use Swift Package Manager, so CocoaPods is only needed for plugins that still require it. The summary says which platforms are ready to build.

## Configuration

```ts
import { defineConfig } from "@kaitoi/forge";

export default defineConfig({
  appId: "com.example.todo",
  appName: "Todo Lists",
  appDisplayName: "Todo",
  theme: "system",
  input: "./dist",
  output: "./build",
  platforms: ["ios", "android"],
  assets: {
    icon: "./assets/icon.png",
    splash: "./assets/splash.png"
  },
  capacitor: {
    // Optional. Launch screen color; defaults to the icon's background, then the page's.
    // Also painted behind the page if the page sets no background of its own.
    backgroundColor: "#0f172a",
    allowNavigation: []
  },
  plugins: {
    camera: true,
    share: true
  }
});
```

Forge reads `forge.config.ts`, `.mts`, `.js` or `.mjs` from the working directory. `npx @kaitoi/forge init --yes --app-name "Todo" --app-id com.example.todo` writes one. Plugins (camera, filesystem, notifications, haptics, share, biometrics) add their native code to the app; to call them from the web app, install the same Capacitor 8 packages there. See the skill's [config reference](packages/cli/skills/kaitoi-forge/references/config.md).

## How the web app is packaged

Forge copies the input into the app and edits only what a phone needs in `index.html`: `viewport-fit=cover`, a theme color, safe-area padding when the page doesn't handle the safe areas itself, a short startup splash, and Twemoji images for emoji. Everything else stays byte for byte as written. See [making a web app work well as a native app](packages/cli/skills/kaitoi-forge/references/mobile-ready.md).

A folder input is copied whole. A single HTML file can load local files by path (scripts, stylesheets, images, fonts), including files outside its folder such as `../shared/app.js`; Forge copies those in and rewrites the references. Missing files produce warnings. Files that only JavaScript loads at runtime can't be detected from a single file, so pass the folder instead.

Forge installs Capacitor into each generated project with the package manager that launched it (`npm` by default, `pnpm` under `pnpm exec`); set `FORGE_PACKAGE_MANAGER=npm|pnpm` to choose.

## What gets generated

```text
build/
  .forge-cache/<hash>/capacitor/   the generated Capacitor project, reused while nothing changes
    capacitor.config.json
    ios/  android/  www/
  preview/ios.png                   preview screenshots
  native-project/                   forge export
  metadata/
    last-project.txt
    capacitor.config.json
```

Forge keeps the three most recent cache entries. Each holds a full Capacitor project: about 100 MB of dependencies, and around 300 MB once both platforms are compiled. iOS and Android share an entry, so a `build` followed by a `preview` reuses it.

```sh
open "$(cat build/metadata/last-project.txt)/ios/App/App.xcodeproj"
```

## Development

This repo is a pnpm monorepo. `packages/cli` is the published `@kaitoi/forge` package. The other packages are internal and bundled into it at build time:

- `packages/cli`: the CLI, the programmatic API, and the agent skill (`skills/kaitoi-forge`)
- `packages/core`: config loading, the build pipeline, preview, export, dev, doctor
- `packages/templates`: Capacitor project generation
- `packages/platform-ios`, `packages/platform-android`: native builds, simulators, emulators
- `packages/shared`: schemas, types, processes, filesystem, hashing, logging

```sh
pnpm install
pnpm forge --version      # runs the CLI from source
pnpm typecheck && pnpm lint && pnpm test && pnpm build
pnpm forge --cwd examples/kaitoi-export preview index.html --platform ios --icon icon.svg
```

To release, bump the version in `packages/cli/package.json`, then:

```sh
pnpm --filter @kaitoi/forge build
pnpm --filter @kaitoi/forge pack   # inspect the tarball first
pnpm --filter @kaitoi/forge publish
```

Packing runs `scripts/prepack.mjs`, which copies this README and the license into the package and makes the README's relative links absolute, since npm would resolve them from `packages/cli`.

## License

MIT
