# Troubleshooting

With `--json`, a failed command prints `{ "ok": false, "error": { code, message, suggestion } }`
and exits with code 1. Start with `suggestion`. When a tool such as Gradle, xcodebuild or npm
failed, it holds the last 20 lines of that tool's output. To see everything, rerun with
`--verbose`: the tools' full output then streams to stderr while stdout keeps the JSON.

| Code | What happened | What to do |
|---|---|---|
| `INPUT_NOT_FOUND` | The input path doesn't exist. | Build the web app first, then pass its output folder (`dist`, `build`, `out`) or HTML file. Relative paths resolve against `--cwd`. |
| `CONFIG_NOT_FOUND` | `--config` names a missing file. | Fix the path, or leave `--config` out and pass flags. |
| `CONFIG_INVALID` | A setting is invalid; `suggestion` lists each one. | Most often `appId`: it needs at least two dot-separated parts, each starting with a letter (`com.example.todo`). |
| `CONFIG_LOAD_FAILED` | The config file threw while loading. | The message includes the cause, usually a syntax error or a bad import. |
| `INVALID_USAGE`, `INVALID_OPTION` | An unknown flag, or a bad value such as `--platform web`. | `npx kaitoi-forge <command> --help` lists the flags. |
| `COMMAND_FAILED` | A tool Forge runs failed. | See the tool-specific notes below. |
| `COMMAND_TIMED_OUT` | A device command didn't answer in time. | Usually a simulator or emulator stuck while booting. Retry once; if it fails again, tell the user, who may need to restart it. |
| `NO_PLATFORM` | No platform was given and the config lists none. | Pass `--platform ios` or `--platform android`. |
| `PLATFORM_UNSUPPORTED` | iOS was requested on a computer that isn't a Mac. | Build Android here; iOS needs macOS with Xcode. |
| `NO_DEVICE` | No simulator or emulator matched, or none exists. | `suggestion` lists the available ones. For Android, the user creates an emulator in Android Studio > Device Manager. |
| `ANDROID_SDK_NOT_FOUND` | No Android SDK. | Run `doctor --json` and pass its suggestion to the user. |
| `DEVICE_START_FAILED`, `DEVICE_BOOT_TIMEOUT` | The Android emulator didn't start or boot. | Ask the user to start it once from Android Studio. Emulators also need free disk space and memory. |
| `LAUNCH_FAILED` | The app installed but didn't start. | Check that `appId` matches the installed build. Rebuild with `--clean`. |
| `NO_ARTIFACT` | The native build finished without an app to install. | Rerun with `--verbose` and read the build output. |
| `NO_FREE_PORT` | `dev` found no free port. | Pass `--port`. |

## npm warns about install scripts

Recent npm versions skip dependencies' install scripts until the project approves them, and
end `npm install` with a list of the ones skipped, such as
`sharp@0.34.5 (install: node install/check.js || npm run build)`. This is expected. sharp's
script only compiles sharp from source, which happens when a system-wide libvips is installed
or a source build is requested. Otherwise npm installs a prebuilt binary
(`@img/sharp-<platform>`) and the script has nothing to do. Forge renders icons and splash
screens with that binary.

Nothing is broken, so don't approve install scripts, rebuild sharp or reinstall to make the
warning go away. If the user wants it gone, `npm install-scripts deny sharp` records that
decision in their `package.json`. That only works in a project: npm can't deny scripts for a
global install (`npm install -g`), so there the warning just stays.

## When a tool fails (`COMMAND_FAILED`)

The failed command is named in `message`.

- **`npm install`** (installing Capacitor into the generated project): this needs network
  access to the npm registry. Retry once for network errors. To use pnpm instead, set
  `FORGE_PACKAGE_MANAGER=pnpm`.
- **`xcodebuild`**: "unable to find utility" or "requires Xcode" means Xcode isn't set up, so run
  `doctor`. Look in the output for "error:" lines; many failures go away after a retry with
  `--clean`, which regenerates the cached project.
- **`./gradlew`**: "SDK location not found" means the Android SDK isn't installed or
  `ANDROID_HOME` is wrong. "Unsupported class file major version" or "requires Java 17" means
  the wrong JDK: Forge needs JDK 17 or newer. The first Gradle build downloads a lot, so give it
  time.
- **`cap sync`** or **`cap add`**: usually a broken generated project. Retry with `--clean`.
- **`capacitor-assets`**: icon or splash generation failed. This is a warning, not a failure:
  the app builds with Capacitor's default icons. Check that `--icon` is a valid square PNG or SVG.

## The app shows a blank or broken screen

1. Check `warnings` in the result for files that weren't found.
2. Make sure Forge got the build output folder, not the source folder. A source `index.html`
   that loads `/src/main.tsx` only works with a dev server.
3. Look for a bundler `base` set to a subfolder: assets then load from paths that don't exist.
4. Check for code that needs a server, such as `fetch("/api/…")` against the app's own origin.
   Point it at a real API URL instead.
5. Increase `--wait` in case the app is still loading when the screenshot is taken.

## Builds are slow

The first build of an app takes minutes. After that Forge reuses a cached project, keyed by
the input files, the settings and the assets, and only recompiles. `--clean` and
`--no-incremental` throw the cache away, so use them only to fix a broken build.
