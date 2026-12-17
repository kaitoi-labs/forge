// The programmatic API: the same operations as the CLI, as functions that return results.
// The CLI commands call these too, so both behave the same.
import path from "node:path";
import {
  buildApp,
  createConfig,
  exportNativeProject,
  loadConfig,
  mergeConfig,
  previewApp,
  runDoctor,
  summarizeDoctor,
  type BuildResult,
  type DoctorReport,
  type ExportResult,
  type PreviewOptions,
  type PreviewResult
} from "@kaitoi/forge-core";
import {
  ForgeError,
  pathExists,
  type BuildOptions,
  type CommandContext,
  type ExportOptions,
  type ForgeConfig,
  type ForgeConfigInput,
  type ForgePlatform,
  type Logger,
  type NativeTheme
} from "@kaitoi/forge-shared";

/** Config files Forge looks for when none is named. */
export const configFileNames = ["forge.config.ts", "forge.config.mts", "forge.config.js", "forge.config.mjs"];

export interface ConfigOptions {
  /** The directory relative paths are resolved against. Defaults to process.cwd(). */
  cwd?: string;
  /**
   * The config itself, or the path of a config file. Defaults to forge.config.ts (or .mts, .js,
   * .mjs) in cwd when there is one; otherwise the options below are the whole config.
   */
  config?: string | ForgeConfigInput;
  /** The web app: an HTML file, or a folder with an index.html, such as a build's dist folder. */
  input?: string;
  output?: string;
  appName?: string;
  /** The short name under the home-screen icon. Defaults to appName. */
  displayName?: string;
  /** The bundle id / application id, for example com.example.todo. */
  appId?: string;
  theme?: NativeTheme;
  platforms?: ForgePlatform[];
  icon?: string;
  splash?: string;
  splashDark?: string;
}

export interface RunOptions {
  /** Receives progress messages. Nothing is printed without one. */
  logger?: Logger;
}

export type BuildAppOptions = ConfigOptions & BuildOptions & RunOptions;
export type PreviewAppOptions = ConfigOptions & Omit<PreviewOptions, "build"> & Pick<BuildOptions, "clean" | "incremental"> & RunOptions;
export type ExportProjectOptions = ConfigOptions & ExportOptions & RunOptions;

/** Resolves the config the way the CLI does: a config file or object, with the other options on top. */
export async function resolveConfig(options: ConfigOptions = {}): Promise<ForgeConfig> {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const overrides = configOverrides(options);

  if (options.config && typeof options.config === "object") {
    return createConfig(mergeConfig(options.config, overrides), cwd);
  }

  const configFile = options.config ?? await findConfigFile(cwd);
  if (configFile) {
    if (!(await pathExists(path.resolve(cwd, configFile)))) {
      throw new ForgeError(`Config file not found: ${configFile}`, {
        code: "CONFIG_NOT_FOUND",
        suggestion: "Pass the path of an existing config file, or leave --config out and pass the settings as flags."
      });
    }
    return loadConfig({ cwd, configFile, overrides });
  }

  const appName = options.appName ?? "Kaitoi App";
  return createConfig(mergeConfig({
    appId: deriveAppId(appName),
    appName,
    input: "./dist",
    output: "./build"
  }, overrides), cwd);
}

/** Generates the native projects and, unless skipNativeBuild is set, compiles them. */
export async function build(options: BuildAppOptions = {}): Promise<BuildResult> {
  const config = await resolveConfig(options);
  return buildApp(config, contextFor(options), {
    clean: options.clean,
    incremental: options.incremental,
    release: options.release,
    skipNativeBuild: options.skipNativeBuild
  });
}

/** Builds the app, runs it on an iOS simulator or Android emulator, and saves a screenshot. */
export async function preview(options: PreviewAppOptions = {}): Promise<PreviewResult> {
  const config = await resolveConfig(options);
  return previewApp(config, contextFor(options), {
    platform: options.platform,
    device: options.device,
    screenshot: options.screenshot,
    wait: options.wait,
    shutdown: options.shutdown,
    build: { clean: options.clean, incremental: options.incremental }
  }, options.logger);
}

/** Writes a standalone Capacitor project to open in Xcode or Android Studio. */
export async function exportProject(options: ExportProjectOptions = {}): Promise<ExportResult> {
  const config = await resolveConfig(options);
  return exportNativeProject(config, contextFor(options), { zip: options.zip, template: options.template });
}

/** Checks the tools each platform needs, and whether iOS and Android builds can run here. */
export async function doctor(): Promise<DoctorReport> {
  return summarizeDoctor(await runDoctor());
}

export function configOverrides(options: ConfigOptions): Partial<ForgeConfigInput> {
  return {
    appName: options.appName,
    appDisplayName: options.displayName,
    appId: options.appId,
    theme: options.theme,
    input: options.input,
    output: options.output,
    platforms: options.platforms,
    assets: {
      icon: options.icon,
      splash: options.splash,
      splashDark: options.splashDark
    }
  };
}

async function findConfigFile(cwd: string): Promise<string | undefined> {
  for (const name of configFileNames) {
    if (await pathExists(path.join(cwd, name))) return name;
  }
  return undefined;
}

function contextFor(options: ConfigOptions): CommandContext {
  return { cwd: path.resolve(options.cwd ?? process.cwd()) };
}

/** A valid bundle id from an app name: every part must start with a letter. */
export function deriveAppId(appName: string): string {
  const parts = appName
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((part) => /^[a-z]/.test(part) ? part : `app${part}`);
  return `io.kaitoi.${parts.join(".") || "app"}`;
}
