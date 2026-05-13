import ora from "ora";
import type { Command } from "commander";
import { buildApp, createConfig, hasConfig, loadConfig } from "@kaitoi/forge-core";
import type { ForgeConfigInput, ForgePlatform, NativeTheme } from "@kaitoi/forge-shared";
import { getContext, getLogger } from "../context.js";

interface BuildCommandOptions {
  config: string;
  appName?: string;
  displayName?: string;
  appId?: string;
  theme?: NativeTheme;
  input?: string;
  output?: string;
  platform?: string[];
  platforms?: string;
  icon?: string;
  splash?: string;
  splashDark?: string;
  clean?: boolean;
  incremental?: boolean;
  release?: boolean;
  skipNativeBuild?: boolean;
}

export function registerBuildCommand(program: Command): void {
  program.command("build")
    .description("Build native iOS and Android projects from local HTML.")
    .argument("[input]", "HTML file or static directory to package")
    .option("-c, --config <path>", "Config file", "forge.config.ts")
    .option("--app-name <name>", "Application display name")
    .option("--display-name <name>", "Short home-screen name")
    .option("--app-id <id>", "Native bundle id, for example io.kaitoi.myapp")
    .option("--theme <mode>", "Native color scheme: system, light, or dark", "system")
    .option("--input <path>", "Override input")
    .option("--output <path>", "Override output")
    .option("--platform <name>", "Platform to build: ios or android. Can be repeated.", collectPlatform, [])
    .option("--platforms <items>", "Comma-separated platforms: ios,android")
    .option("--icon <path>", "Source app icon PNG or SVG")
    .option("--splash <path>", "Source splash image PNG or SVG")
    .option("--splash-dark <path>", "Dark-mode splash image PNG or SVG")
    .option("--clean", "Clear Forge cache before building")
    .option("--no-incremental", "Disable incremental cache reuse")
    .option("--release", "Build release artifacts where supported")
    .option("--skip-native-build", "Generate/sync native projects without compiling")
    .action(async (input: string | undefined, options: BuildCommandOptions, command) => {
      const context = getContext(command);
      const logger = getLogger(command);
      const spinner = ora("Preparing build").start();
      const overrides = createOverrides(input, options);
      const config = await hasConfig(context.cwd, options.config)
        ? await loadConfig({ cwd: context.cwd, configFile: options.config, overrides })
        : createConfig(createInlineConfig(input, options), context.cwd);
      spinner.text = "Generating Capacitor project";
      const result = await buildApp(config, context, options);
      spinner.succeed(result.cacheHit ? "Reused cached native project" : "Generated native project");
      logger.info(`Project cache: ${result.projectDir}`);
      for (const artifact of result.artifacts) {
        logger.success(`${artifact.platform} ${artifact.type}: ${artifact.path}`);
      }
      if (options.skipNativeBuild) {
        logger.detail("Native compilation was skipped. Open the generated ios/android project in Xcode or Android Studio to run it.");
      }
    });
}

function createOverrides(input: string | undefined, options: BuildCommandOptions): Partial<ForgeConfigInput> & { platforms?: ForgePlatform[] } {
  return {
    appName: options.appName,
    appDisplayName: options.displayName,
    appId: options.appId,
    theme: options.theme,
    input: input ?? options.input,
    output: options.output,
    platforms: parsePlatforms(options),
    assets: {
      icon: options.icon,
      splash: options.splash,
      splashDark: options.splashDark
    }
  };
}

function createInlineConfig(input: string | undefined, options: BuildCommandOptions): ForgeConfigInput {
  const appName = options.appName ?? "Kaitoi App";
  return {
    appId: options.appId ?? deriveAppId(appName),
    appName,
    appDisplayName: options.displayName,
    theme: options.theme ?? "system",
    input: input ?? options.input ?? "./dist/index.html",
    output: options.output ?? "./build",
    platforms: parsePlatforms(options) ?? ["ios", "android"],
    assets: {
      icon: options.icon,
      splash: options.splash,
      splashDark: options.splashDark
    }
  };
}

function collectPlatform(value: string, previous: string[]): string[] {
  return [...previous, value];
}

function parsePlatforms(options: Pick<BuildCommandOptions, "platform" | "platforms">): ForgePlatform[] | undefined {
  const values = [
    ...(options.platform ?? []),
    ...(options.platforms ? [options.platforms] : [])
  ]
    .flatMap((item) => item.split(","))
    .map((item) => item.trim())
    .filter(Boolean);

  return values.length > 0 ? values as ForgePlatform[] : undefined;
}

function deriveAppId(appName: string): string {
  const slug = appName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .replace(/\.+/g, ".");
  const safeSlug = /^[a-z]/.test(slug) ? slug : `app.${slug || "kaitoi"}`;
  return `io.kaitoi.${safeSlug}`;
}
