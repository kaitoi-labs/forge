import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { addAndroid, buildAndroid } from "@kaitoi/forge-platform-android";
import { addIos, buildIosProject, getIosProjectFile } from "@kaitoi/forge-platform-ios";
import { capacitorConfigFileName, createCapacitorProjectTemplate } from "@kaitoi/forge-templates";
import {
  copyDir,
  emptyDir,
  ensureDir,
  ForgeError,
  hashPath,
  hashText,
  installProjectDependencies,
  isDirectory,
  pathExists,
  readTextFile,
  run,
  toErrorMessage,
  writeTextFile,
  type BuildOptions,
  type CommandContext,
  type ForgeConfig,
  type NativeArtifact
} from "@kaitoi/forge-shared";
import { generateNativeAssets, inferIconBackground, prepareAssets } from "./assets.js";
import { inferInitialBackgroundColor, inspectLocalAssets, packageHtmlApp, validateInput, type PackageHtmlResult } from "./html.js";
import { applyNativeProjectSettings } from "./native-labels.js";

/** Bump when the generated project layout changes, so older cache entries aren't reused. */
const cacheVersion = "3";
/** Cache entries kept per output directory. Each holds a full Capacitor project (~100 MB). */
const cacheEntriesToKeep = 3;

export interface BuildResult {
  projectDir: string;
  artifacts: NativeArtifact[];
  cacheHit: boolean;
  warnings: string[];
}

export interface RuntimeConfig {
  /** The config, with capacitor.backgroundColor resolved to the launch screen color. */
  config: ForgeConfig;
  /** The background set in config, if any. Painted only on pages without their own. */
  explicitBackgroundColor?: string;
}

export interface PreparedProject {
  projectDir: string;
  runtime: RuntimeConfig;
  warnings: string[];
}

export async function buildApp(config: ForgeConfig, context: CommandContext, options: BuildOptions = {}): Promise<BuildResult> {
  await validateInput(config.input);
  const runtime = await resolveRuntimeConfig(config);
  const resolved = runtime.config;
  await ensureDir(resolved.output);

  const local = await inspectLocalAssets(resolved.input);
  const warnings = [...local.warnings];
  const cacheDir = path.join(resolved.output, ".forge-cache");
  const buildHash = (await computeBuildHash(runtime, local.localFiles)).slice(0, 16);
  const incremental = options.incremental !== false;
  const projectDir = incremental
    ? path.join(cacheDir, buildHash, "capacitor")
    : await mkdtemp(path.join(os.tmpdir(), "kaitoi-forge-"));

  if (options.clean) {
    await emptyDir(cacheDir);
  }

  const cacheMarker = path.join(projectDir, ".forge-build-hash");
  const cacheHit = await pathExists(cacheMarker);
  if (!cacheHit) {
    await emptyDir(projectDir);
    await createCapacitorProjectTemplate({ config: resolved, targetDir: projectDir });
    await prepareAssets(resolved, projectDir);
    await packageWebApp(runtime, projectDir);
  }

  if (!context.dryRun) {
    await installProjectDependencies(projectDir);
    await addPlatforms(resolved, projectDir);
    await run("cap", ["sync"], { cwd: projectDir });
    await applyNativeProjectSettings(resolved, projectDir);
    warnings.push(...await tryGenerateAssets(projectDir));
  }
  // Written only once the native project is set up, so a failed build is regenerated next
  // time instead of being reused. Rewriting it on every build also marks the entry as recent.
  await writeTextFile(cacheMarker, `${buildHash}\n`);

  const artifacts: NativeArtifact[] = [];
  if (!options.skipNativeBuild && !context.dryRun) {
    if (resolved.platforms.includes("android")) {
      artifacts.push(...await buildAndroid(projectDir, Boolean(options.release)));
    }
    if (resolved.platforms.includes("ios")) {
      artifacts.push(...await buildIosProject(projectDir, Boolean(options.release)));
    }
  } else {
    for (const platform of resolved.platforms) {
      artifacts.push({
        platform,
        type: "project",
        path: platform === "ios" ? await getIosProjectFile(projectDir) : path.join(projectDir, "android")
      });
    }
  }

  await copyBuildMetadata(resolved, projectDir);
  if (incremental) {
    await pruneCache(cacheDir, path.dirname(projectDir));
  }
  return { projectDir, artifacts, cacheHit, warnings };
}

export async function prepareNativeProject(
  config: ForgeConfig,
  context: CommandContext,
  targetDir: string,
  options: { cleartext?: boolean } = {}
): Promise<PreparedProject> {
  await validateInput(config.input);
  const runtime = await resolveRuntimeConfig(config);
  await emptyDir(targetDir);
  await createCapacitorProjectTemplate({ config: runtime.config, targetDir, cleartext: options.cleartext });
  await prepareAssets(runtime.config, targetDir);
  const packaged = await packageWebApp(runtime, targetDir);
  const warnings = [...packaged.warnings];
  if (!context.dryRun) {
    await installProjectDependencies(targetDir);
    await addPlatforms(runtime.config, targetDir);
    await run("cap", ["sync"], { cwd: targetDir });
    await applyNativeProjectSettings(runtime.config, targetDir);
    warnings.push(...await tryGenerateAssets(targetDir));
  }
  return { projectDir: targetDir, runtime, warnings };
}

/** Writes the packaged web app into a project's www directory. */
export async function packageWebApp(runtime: RuntimeConfig, projectDir: string): Promise<PackageHtmlResult> {
  return packageHtmlApp({
    input: runtime.config.input,
    webDir: path.join(projectDir, "www"),
    startupSplash: path.join(projectDir, "assets", "splash.png"),
    backgroundColor: runtime.explicitBackgroundColor,
    launchBackgroundColor: runtime.config.capacitor.backgroundColor
  });
}

/**
 * The launch screen uses the configured color, else the icon's background (so it matches the
 * generated splash), else the page's own background. The page itself is only repainted when
 * the config sets a color and the page has none.
 */
export async function resolveRuntimeConfig(config: ForgeConfig): Promise<RuntimeConfig> {
  const explicit = config.capacitor.backgroundColor;
  const launchBackgroundColor = explicit
    ?? (config.assets.icon && await pathExists(config.assets.icon) ? await inferIconBackground(config.assets.icon) : undefined)
    ?? await inferPageBackground(config.input)
    ?? "#ffffff";

  return {
    config: { ...config, capacitor: { ...config.capacitor, backgroundColor: launchBackgroundColor } },
    explicitBackgroundColor: explicit
  };
}

async function inferPageBackground(input: string): Promise<string | undefined> {
  try {
    const htmlFile = await isDirectory(input) ? path.join(input, "index.html") : input;
    return inferInitialBackgroundColor(await readTextFile(htmlFile));
  } catch {
    return undefined;
  }
}

/**
 * The platform list isn't part of the hash: a missing platform is added to the cached project,
 * so `build` for both platforms and `preview --platform ios` share one project.
 */
async function computeBuildHash(runtime: RuntimeConfig, localFiles: string[]): Promise<string> {
  const { config } = runtime;
  const parts = [
    `cache:${cacheVersion}`,
    `config:${JSON.stringify({ ...runtime, config: { ...config, platforms: undefined } })}`,
    `input:${await hashPath(config.input)}`
  ];
  for (const asset of [config.assets.icon, config.assets.splash, config.assets.splashDark]) {
    if (asset && await pathExists(asset)) parts.push(`asset:${asset}:${await hashPath(asset)}`);
  }
  for (const file of [...localFiles].sort()) {
    parts.push(`local:${file}:${await hashPath(file)}`);
  }
  return hashText(parts.join("\n"));
}

async function pruneCache(cacheDir: string, current: string): Promise<void> {
  const entries = await readdir(cacheDir, { withFileTypes: true }).catch(() => []);
  const dated = await Promise.all(entries.filter((entry) => entry.isDirectory()).map(async (entry) => {
    const dir = path.join(cacheDir, entry.name);
    const marker = path.join(dir, "capacitor", ".forge-build-hash");
    const time = await stat(marker).then((info) => info.mtimeMs, () => stat(dir).then((info) => info.mtimeMs, () => 0));
    return { dir, time };
  }));
  const stale = dated
    .filter((entry) => entry.dir !== current)
    .sort((a, b) => b.time - a.time)
    .slice(cacheEntriesToKeep - 1);
  await Promise.all(stale.map((entry) => rm(entry.dir, { recursive: true, force: true, maxRetries: 3 })));
}

async function addPlatforms(config: ForgeConfig, projectDir: string): Promise<void> {
  await Promise.all(config.platforms.map(async (platform) => {
    if (platform === "android") await addAndroid(projectDir);
    if (platform === "ios") await addIos(projectDir);
  }));
}

async function tryGenerateAssets(projectDir: string): Promise<string[]> {
  const assetsDir = path.join(projectDir, "assets");
  const sources = await readdir(assetsDir).catch(() => [] as string[]);
  if (!sources.some((name) => /^(?:icon|splash)(?:-dark)?\./.test(name))) return [];

  try {
    await generateNativeAssets(projectDir);
    return [];
  } catch (error) {
    const detail = error instanceof ForgeError && error.suggestion ? `\n${error.suggestion}` : "";
    return [`Couldn't generate native icons and splash screens, so the app uses Capacitor's defaults. ${toErrorMessage(error)}${detail}`];
  }
}

async function copyBuildMetadata(config: ForgeConfig, projectDir: string): Promise<void> {
  const metadataDir = path.join(config.output, "metadata");
  await ensureDir(metadataDir);
  await writeTextFile(path.join(metadataDir, "last-project.txt"), `${projectDir}\n`);
  await rm(path.join(metadataDir, "capacitor.config.ts"), { force: true });
  await copyDir(path.join(projectDir, capacitorConfigFileName), path.join(metadataDir, capacitorConfigFileName));
}
