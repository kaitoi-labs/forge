# Changelog

## 0.2.4 - 2026-12-20

### Changed

- Forge is now published as `@kaitoi/forge` from [kaitoi-labs/forge](https://github.com/kaitoi-labs/forge). The `forge` and `kaitoi-forge` commands and skill directory stay the same.
- New configs import `@kaitoi/forge`. The config loader accepts both names so existing projects still build.

### Fixed

- Updated the image tooling used for app icons and splash screens from sharp 0.34.5 to 0.35.6.

## 0.2.3 - 2026-12-18

### Changed

- `forge skill install` also installs the skill into `.agents/skills`, the folder Codex, Gemini CLI and other agents read, next to `.claude/skills` for Claude Code. With `--global` that's `~/.agents/skills` and `~/.claude/skills`. The JSON result and `installSkill()` add `paths`, listing every installed copy.
- `forge skill install --dir` expands a leading `~` itself, for Windows shells that pass it through.

### Fixed

- The links in the README on npmjs.com work. npm resolves relative links from the package's folder in the repo, which pointed them at `packages/cli/packages/cli/...`; the packed README now uses absolute GitHub links.

## 0.2.2 - 2026-12-17

### Documentation

- The README explains how to install Forge globally with its agent skill, so coding agents can use it in any project.
- The install-scripts note says that `npm install-scripts deny sharp` only works in a project; for a global install, the warning can be ignored.

## 0.2.1 - 2026-12-17

### Documentation

- The README and the agent skill explain npm's warning that `sharp`'s install script was skipped: it's expected and harmless, so agents don't try to fix it.

## 0.2.0 - 2026-12-17

### Added

- `kaitoi-forge` is one installable npm package. The internal packages are compiled into it, so `npm install -D kaitoi-forge` or `npx kaitoi-forge` is all a project needs.
- `--json` on every command, for scripts and coding agents. Results print as one JSON object on stdout; failures print `{ "ok": false, "error": { "code", "message", "suggestion" } }` and exit with status 1. Subprocess output goes to stderr. `forge dev --json` prints JSON Lines.
- Error codes such as `INPUT_NOT_FOUND`, `CONFIG_INVALID`, `NO_DEVICE` and `COMMAND_FAILED`, in JSON output and on `ForgeError.code`.
- `forge preview`: builds the app, installs it on an iOS Simulator or Android emulator (booting one if needed), launches it and saves a screenshot. `--shutdown` stops a device that Forge started.
- A code API: `build`, `preview`, `exportProject`, `doctor` and `resolveConfig`, with TypeScript types.
- An agent skill shipped in the package, covering the workflow, configuration, mobile-ready web apps and troubleshooting. `forge skill install` copies it into `.claude/skills` (or `--global`, or `--dir`); `forge skill path` prints where it is.
- `build`, `preview`, `export` and `dev` all accept the settings flags (`--app-name`, `--app-id`, `--icon`, `--theme`, `--platform`, ...) and work without a config file.
- `forge doctor` reports whether each platform is ready to build, and finds adb inside the Android SDK when it isn't on `PATH`.
- iOS apps with `camera` or `biometrics` enabled get default camera, photo library and Face ID usage descriptions. iOS stops an app that opens the camera without one, and App Review rejects it. Descriptions already in `Info.plist` are kept.

### Changed

- The default input is `./dist` instead of `./dist/index.html`.
- Forge installs the generated project's dependencies with the package manager it was run with (npm or pnpm), instead of always requiring pnpm. Set `FORGE_PACKAGE_MANAGER` to choose.
- iOS and Android builds share one cached project, so building the second platform no longer starts from scratch. Existing caches are rebuilt once.
- `forge doctor --json` adds `platforms` with readiness per platform. The `pnpm` check is now `package-manager`.
- `forge init` creates only `assets/`, not the unused `icons/`, `splash/`, `templates/` and `output/` folders. With `--json` it doesn't prompt.

### Fixed

- `forge doctor` reported missing tools as installed: a command that doesn't exist counted as a success, so adb and CocoaPods showed as found when they weren't.
- The iOS `theme` setting had no effect on Capacitor 8 projects: it was written into a nested dictionary of `Info.plist` instead of the top level.
- App ids derived from names with numbers, such as "Todo 2", were invalid bundle ids and failed config validation.
- The installed `forge` command did nothing when run through a symlink (`node_modules/.bin`, global installs) or from a path with spaces. The CLI entry now always runs.
- Builds failed outside this repository because generated projects used `capacitor.config.ts` without TypeScript installed. Generated projects now use `capacitor.config.json`.
- Native plugins installed at `latest`, which no longer matches the pinned Capacitor 8. Plugins are now pinned to Capacitor 8 releases. Biometrics now uses `@capgo/capacitor-native-biometric`; the previous package isn't published on npm.
- Configs written by `forge init` failed to load where `kaitoi-forge` isn't installed. Load errors now include their cause.
- `theme` in `forge.config.ts` was always overridden by the `--theme` default.
- Safe-area padding was added to pages that already handle safe areas, pushing content down and clipping the bottom.
- Emoji replacement corrupted HTML: entities were double-escaped, `$` patterns in inline scripts were mangled, attributes containing `>` broke, and `<title>`/`<textarea>` gained markup.
- Forge overrode the page's fonts and forced an emoji font onto `.icon` elements, breaking icon fonts.
- Background detection only read the first `body` rule and 6-digit hex colors, and the icon's color replaced the page's own background.
- Local files referenced by a single HTML file were not packaged, without any warning.
- Failed commands showed no useful output when the tool printed its error on stdout, and `--verbose` didn't show subprocess output.
- The Android launch background setting had no effect.
- `forge dev` started live reload without a server, and ignored `--dev-server` and `--no-live-reload`.
- iOS builds never compiled; they now produce an iOS Simulator app. The README pointed at `App.xcworkspace`, which Capacitor 8 doesn't generate.
- `forge doctor` missed the Android SDK at its default location and flagged Capacitor as missing.
- The build cache grew without limit and ignored changes to the icon's contents.
- The startup splash overlay added a fixed 2.5 seconds to every launch; it now fades after about 0.65 seconds.

## 0.1.0

- Initial open source scaffold.
- Added CLI commands: `init`, `build`, `dev`, `doctor`, and `export`.
- Added TypeScript config validation and native capability mapping.
