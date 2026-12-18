---
name: kaitoi-forge
description: Turn a web app into native iOS and Android apps with Kaitoi Forge (the `kaitoi-forge` npm package, `forge` CLI). Forge generates the Capacitor projects, icons, splash screens and native settings, compiles an iOS Simulator app or Android APK, and screenshots the app running on a simulator or emulator, so no native boilerplate has to be written by hand. Use this skill whenever the user wants a web app, HTML page, PWA, prototype or site (React, Vue, Svelte, Vite, Next static export, plain HTML) as an iPhone, iOS, Android or mobile app, an APK or AAB, a "native wrapper", or wants to see it on a phone simulator, even if they never mention Forge or Capacitor. Also use it when a forge.config.ts exists or a forge command fails.
---

# Kaitoi Forge: web app to native app

Forge takes a static web app, meaning an HTML file or a folder with an `index.html` such as a
build's `dist`, and produces native iOS and Android apps around it with Capacitor. You don't
write Xcode or Gradle projects, Capacitor config, icon sets or splash screens: Forge generates
them on every build.

What Forge does not do, so you can set expectations with the user:
- It doesn't run your bundler. Build the web app first, then hand Forge the output folder.
- It doesn't run server code. The app loads its files from the device; anything dynamic has to
  come from an API on the network.
- It doesn't sign apps for devices or the stores. iOS builds are for the Simulator; release
  signing happens in Xcode or Android Studio (see "Shipping to the stores" below).
- It doesn't install Xcode, the Android SDK or Java. `doctor` says what's missing.

## Running Forge

Use `npx kaitoi-forge <command>`. It runs the project's copy, else a global install
(`npm install -g kaitoi-forge`), else downloads the package. Where `kaitoi-forge` is installed,
`npx forge <command>` works too. Without an install, `npx forge` would fetch an unrelated
package called `forge`, so spell out `kaitoi-forge`.

Recent npm versions warn during install that `sharp`'s install script was skipped. That's
expected and harmless; don't approve scripts or rebuild anything for it (see
[references/troubleshooting.md](references/troubleshooting.md#npm-warns-about-install-scripts)).

Pass `--json` to every command. The result then arrives as a single JSON object on stdout,
and progress goes to stderr:

```json
{ "ok": true, "command": "build", "projectDir": "…", "cacheHit": false, "warnings": [], "artifacts": [{ "platform": "ios", "type": "app", "path": "…/App.app" }] }
```

A failure exits with code 1 and prints:

```json
{ "ok": false, "error": { "code": "INPUT_NOT_FOUND", "message": "…", "suggestion": "…" } }
```

Read `suggestion` before anything else: it says what to change, and for a failed tool such
as Gradle or xcodebuild it holds the last lines of that tool's output. The codes are listed in
[references/troubleshooting.md](references/troubleshooting.md).

**Budget time.** The first build of an app installs Capacitor and compiles a native project,
which takes 1–5 minutes; later builds reuse a cache and take seconds to a minute. Give these
commands a timeout of at least 10 minutes, or run them in the background. Don't kill one that
is quiet, because Gradle and xcodebuild can go a long time without printing anything.

## Workflow

### 1. Check what this machine can build

```bash
npx kaitoi-forge doctor --json
```

Look at `platforms.ios.ready` and `platforms.android.ready`. When a platform isn't ready,
`platforms.<name>.missing` names the missing tools, and the matching entries in `checks` carry
a `suggestion`. Tell the user what's missing and build the platforms that are ready. Don't try
to install Xcode, Android Studio or the SDK yourself: they're large, need the user's accounts
and licence agreements, and the user should decide. iOS needs macOS with Xcode.

### 2. Build the web app and find its output

Run the project's own build (`npm run build` or similar) and find the output folder: usually
`dist` (Vite), `build` (Create React App), or `out` (Next.js with `output: "export"`). Pass
that folder to Forge, not `index.html` inside it, so Forge copies every file, including the
ones only JavaScript refers to. For a single self-contained HTML file, pass the file itself:
Forge then copies the local files the page references.

Both relative (`./assets/app.js`) and root-relative (`/assets/app.js`) paths work, because
the app is served from the root of its own origin.

Forge's default output folder is `./build`. That collides with Create React App's output, so
in that case pass `--output` with another folder, such as `--output native-build`. Add the
output folder to `.gitignore`: it holds generated projects of around 300 MB each once
compiled, and Forge keeps the last three.

### 3. Pick the app's identity

- `--app-id`: the bundle id / application id, in reverse-DNS form such as `com.example.todo`.
  Every part must start with a letter. It's the app's permanent identity in the stores, so ask
  the user when it matters (they may own a domain). Without one, Forge derives
  `io.kaitoi.<app-name>`, which is fine for trying things out.
- `--app-name`: the app's name. `--display-name`: a shorter name under the home-screen icon,
  when the full name is longer than about 12 characters.
- `--icon`: a square PNG or SVG, ideally 1024×1024 and without transparency, since Apple
  rejects app icons with transparent areas. Forge generates every icon size and a splash screen
  from it. Without an icon the app uses Capacitor's placeholder.

### 4. Preview it, and look at the screenshot

```bash
npx kaitoi-forge preview dist --platform ios \
  --app-name "Todo" --app-id com.example.todo --icon ./icon.png --json
```

This builds the app, installs it on a simulator (iOS) or emulator (Android), launches it and
saves a screenshot. The result holds `screenshot` (a PNG path), `device`, `app` and
`build.warnings`. A simulator that's already running is reused; otherwise Forge boots one and
leaves it running so the next preview is quick. Pass `--shutdown` to stop it afterwards, or
`--device "iPhone 17 Pro"` (a simulator name or UDID, an Android serial, or an emulator name)
to choose one.

Open the screenshot with your image-viewing tool and check it the way the user would:
- Content isn't hidden under the status bar, notch or Dynamic Island, and the bottom isn't
  clipped by the home indicator.
- Nothing is pushed down by an empty band at the top. That happens when a page adds a fixed
  offset on top of the safe area inset; see
  [references/mobile-ready.md](references/mobile-ready.md).
- The page shows its real content, not a blank screen or an error. A blank screen usually
  means a missing file or a script error: check `build.warnings` for files that weren't found.
- Text is readable without zooming, and buttons look tappable.

Fix what's wrong in the web app, rebuild the web app, and preview again. The screenshot is
taken 3 seconds after launch; pass `--wait 8` for apps that load data first.

### 5. Build the deliverables

```bash
npx kaitoi-forge build dist --app-name "Todo" --app-id com.example.todo --icon ./icon.png --json
```

`artifacts` lists what was built: `type: "app"` is the iOS Simulator app, `type: "apk"` the
Android debug APK, and with `--release`, `type: "aab"` is an unsigned Android App Bundle. Pass
`--platform ios` or `--platform android` to build one platform. `--skip-native-build` stops
after generating the native projects (`type: "project"`), which is what a user needs to open
them in Xcode or Android Studio.

### 6. Report back

Tell the user what was built, with paths; show or describe the preview screenshot; mention the
warnings; and say what's left for them, such as signing for the stores.

## Config file

Flags are enough for a one-off build. When the app will be built repeatedly, or needs native
plugins or a fixed theme, create a config file so every build uses the same settings:

```bash
npx kaitoi-forge init --yes --json --app-name "Todo" --app-id com.example.todo --input ./dist
```

This writes `forge.config.ts`, which Forge reads automatically. Flags still override it. A
minimal config:

```ts
import { defineConfig } from "kaitoi-forge";

export default defineConfig({
  appId: "com.example.todo",
  appName: "Todo",
  input: "./dist",
  platforms: ["ios", "android"],
  assets: { icon: "./icon.png" },
  plugins: { camera: true }
});
```

Every field, the plugins and how to call them from the web app are in
[references/config.md](references/config.md).

## Making the web app feel native

Forge adds what a page needs to fill the screen: `viewport-fit=cover`, a theme color, and,
only when the page doesn't handle the safe areas itself, padding around the notch and home
indicator. That padding goes on `body`, so `position: fixed` or `sticky` headers and tab bars
still need their own `env(safe-area-inset-*)` offsets. Read
[references/mobile-ready.md](references/mobile-ready.md) before changing a layout for phones.
It covers safe areas, backgrounds, network and API calls, and what Forge changes in the HTML.

## Shipping to the stores

- **iOS**: get the project with `build --skip-native-build --platform ios --json` (or
  `export --json` for a standalone copy), open the `.xcodeproj` in Xcode, choose a signing team
  under Signing & Capabilities, then use Product > Archive to upload to TestFlight or the App
  Store. This needs the user's Apple Developer account.
- **Android**: `build --release --platform android --json` produces an unsigned `.aab`. Sign it
  with the user's upload key (Android Studio: Build > Generate Signed App Bundle) before
  uploading to Google Play.

## Other commands

- `forge dev`: runs the app on a device and reloads it when the web app changes. It's
  interactive and runs until stopped, so it suits a person at the keyboard. As an agent, loop on
  `preview` instead.
- `forge export`: writes a standalone Capacitor project to `<output>/native-project`, with
  `--zip` to archive it.
- From code: `import { build, preview, doctor } from "kaitoi-forge"` takes the same options as
  the flags in camelCase (`appId`, `platforms`, `skipNativeBuild`) and returns the same results.
