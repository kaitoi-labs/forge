import type { Command } from "commander";
import { ForgeError, platformSchema, type ForgePlatform, type NativeTheme } from "@kaitoi/forge-shared";
import type { ConfigOptions } from "./api.js";
import type { CliContext } from "./context.js";

/** The flags every command that builds the app accepts. Without a config file, they're the whole config. */
export interface ConfigFlags {
  config?: string;
  input?: string;
  output?: string;
  appName?: string;
  displayName?: string;
  appId?: string;
  theme?: NativeTheme;
  icon?: string;
  splash?: string;
  splashDark?: string;
}

export function addConfigOptions(command: Command): Command {
  return command
    .argument("[input]", "The web app: an HTML file, or a folder with index.html such as dist (default: ./dist)")
    .option("-c, --config <path>", "Config file (default: forge.config.ts when there is one)")
    .option("--input <path>", "Same as the input argument")
    .option("--output <path>", "Output directory (default: ./build)")
    .option("--app-name <name>", "App name")
    .option("--display-name <name>", "Short name under the home-screen icon (default: the app name)")
    .option("--app-id <id>", "Bundle id / application id, for example com.example.todo")
    // No default here: a default would override `theme` from forge.config.ts.
    .option("--theme <mode>", "Native color scheme: system, light, or dark (default: system)")
    .option("--icon <path>", "App icon, PNG or SVG, ideally 1024x1024")
    .option("--splash <path>", "Splash image, PNG or SVG (default: made from the icon)")
    .option("--splash-dark <path>", "Dark-mode splash image, PNG or SVG");
}

export function configOptionsFrom(context: CliContext, input: string | undefined, flags: ConfigFlags, platforms?: ForgePlatform[]): ConfigOptions {
  return {
    cwd: context.cwd,
    config: flags.config,
    input: input ?? flags.input,
    output: flags.output,
    appName: flags.appName,
    displayName: flags.displayName,
    appId: flags.appId,
    theme: flags.theme,
    platforms,
    icon: flags.icon,
    splash: flags.splash,
    splashDark: flags.splashDark
  };
}

export function collectValues(value: string, previous: string[]): string[] {
  return [...previous, value];
}

/** Platforms from repeated --platform flags and comma-separated --platforms. */
export function parsePlatforms(values: Array<string | undefined>): ForgePlatform[] | undefined {
  const platforms = values
    .flatMap((value) => value?.split(",") ?? [])
    .map((value) => value.trim())
    .filter(Boolean)
    .map(parsePlatform);
  return platforms.length > 0 ? [...new Set(platforms)] : undefined;
}

export function parsePlatform(value: string): ForgePlatform {
  const parsed = platformSchema.safeParse(value.trim().toLowerCase());
  if (!parsed.success) {
    throw new ForgeError(`Unknown platform: ${value}`, { code: "INVALID_OPTION", suggestion: "Use ios or android." });
  }
  return parsed.data;
}

export function parseNumber(name: string, value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new ForgeError(`${name} must be a number of 0 or more, not "${value}".`, { code: "INVALID_OPTION" });
  }
  return number;
}
