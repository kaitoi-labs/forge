import path from "node:path";
import { createJiti } from "jiti";
import {
  ForgeError,
  forgeConfigSchema,
  pathExists,
  type ForgeConfig,
  type ForgeConfigInput,
  type ForgePlatform
} from "@kaitoi/forge-shared";

export function defineConfig(config: ForgeConfigInput): ForgeConfigInput {
  return config;
}

export interface LoadConfigOptions {
  cwd: string;
  configFile?: string;
  overrides?: Partial<ForgeConfigInput> & { platforms?: ForgePlatform[] };
}

export async function loadConfig(options: LoadConfigOptions): Promise<ForgeConfig> {
  const configPath = path.resolve(options.cwd, options.configFile ?? "forge.config.ts");
  const jiti = createJiti(import.meta.url, { interopDefault: true });

  let loaded: unknown;
  try {
    loaded = await jiti.import(configPath, { default: true });
  } catch (error) {
    throw new ForgeError(`Unable to load config at ${path.relative(options.cwd, configPath)}`, {
      suggestion: "Run `forge init` or pass --config with a valid config file.",
      cause: error
    });
  }

  const merged = mergeConfig(loaded as ForgeConfigInput, options.overrides ?? {});
  return parseConfig(merged, options.cwd);
}

export async function hasConfig(cwd: string, configFile = "forge.config.ts"): Promise<boolean> {
  return pathExists(path.resolve(cwd, configFile));
}

export function createConfig(input: ForgeConfigInput, cwd: string): ForgeConfig {
  return parseConfig(input, cwd);
}

function parseConfig(input: ForgeConfigInput, cwd: string): ForgeConfig {
  const parsed = forgeConfigSchema.safeParse(input);
  if (!parsed.success) {
    throw new ForgeError("Invalid forge configuration.", {
      suggestion: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n")
    });
  }

  return normalizeConfigPaths(parsed.data, cwd);
}

export function mergeConfig(base: ForgeConfigInput, overrides: Partial<ForgeConfigInput>): ForgeConfigInput {
  return {
    ...base,
    ...dropUndefined(overrides),
    assets: {
      ...(base.assets ?? {}),
      ...dropUndefined(overrides.assets ?? {})
    },
    capacitor: {
      ...(base.capacitor ?? {}),
      ...dropUndefined(overrides.capacitor ?? {})
    },
    plugins: {
      ...(base.plugins ?? {}),
      ...dropUndefined(overrides.plugins ?? {})
    }
  };
}

function normalizeConfigPaths(config: ForgeConfig, cwd: string): ForgeConfig {
  const absolutize = (value: string | undefined): string | undefined => value ? path.resolve(cwd, value) : undefined;
  return {
    ...config,
    input: path.resolve(cwd, config.input),
    output: path.resolve(cwd, config.output),
    assets: {
      icon: absolutize(config.assets.icon),
      splash: absolutize(config.assets.splash),
      splashDark: absolutize(config.assets.splashDark)
    }
  };
}

function dropUndefined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as Partial<T>;
}
