import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { addAndroid, buildAndroid } from "@kaitoi/forge-platform-android";
import { addIos, buildIosProject } from "@kaitoi/forge-platform-ios";
import { createCapacitorProjectTemplate } from "@kaitoi/forge-templates";
import {
  copyDir,
  emptyDir,
  ensureDir,
  hashPath,
  hashText,
  pathExists,
  readTextFile,
  run,
  writeTextFile,
  type BuildOptions,
  type CommandContext,
  type ForgeConfig,
  type NativeArtifact
} from "@kaitoi/forge-shared";
import { generateNativeAssets, inferIconBackground, prepareAssets } from "./assets.js";
import { inferInitialBackgroundColor, packageHtmlApp, validateInput } from "./html.js";
import { applyNativeProjectSettings } from "./native-labels.js";

export interface BuildResult {
  projectDir: string;
  artifacts: NativeArtifact[];
  cacheHit: boolean;
}

export async function buildApp(config: ForgeConfig, context: CommandContext, options: BuildOptions = {}): Promise<BuildResult> {
  await validateInput(config.input);
  const resolvedConfig = await resolveRuntimeConfig(config);
  await ensureDir(resolvedConfig.output);

  const cacheDir = path.join(resolvedConfig.output, ".forge-cache");
  const inputHash = await hashPath(resolvedConfig.input);
  const configHash = hashText(JSON.stringify(resolvedConfig));
  const buildHash = hashText(`${inputHash}:${configHash}`).slice(0, 16);
  const projectDir = options.incremental !== false
    ? path.join(cacheDir, buildHash, "capacitor")
    : await mkdtemp(path.join(os.tmpdir(), "kaitoi-forge-"));

  if (options.clean) {
    await emptyDir(cacheDir);
  }

  const cacheMarker = path.join(projectDir, ".forge-build-hash");
  const cacheHit = await pathExists(cacheMarker);
  if (!cacheHit) {
    await emptyDir(projectDir);
    await createCapacitorProjectTemplate({ config: resolvedConfig, targetDir: projectDir });
    await prepareAssets(resolvedConfig, projectDir);
    await packageHtmlApp({
      input: resolvedConfig.input,
      backgroundColor: resolvedConfig.capacitor.backgroundColor,
      webDir: path.join(projectDir, "www"),
      startupSplash: path.join(projectDir, "assets", "splash.png")
    });
    await writeTextFile(cacheMarker, `${buildHash}\n`);
  }

  if (!context.dryRun) {
    await run("pnpm", ["install", "--frozen-lockfile=false"], { cwd: projectDir });
    await addPlatforms(resolvedConfig, projectDir);
    await run("pnpm", ["exec", "cap", "sync"], { cwd: projectDir });
    await applyNativeProjectSettings(resolvedConfig, projectDir);
    await tryGenerateAssets(projectDir, context.verbose);
  }

  const artifacts: NativeArtifact[] = [];
  if (!options.skipNativeBuild && !context.dryRun) {
    if (resolvedConfig.platforms.includes("android")) {
      artifacts.push(...await buildAndroid(projectDir, Boolean(options.release)));
    }
    if (resolvedConfig.platforms.includes("ios")) {
      artifacts.push(...await buildIosProject(projectDir));
    }
  } else {
    for (const platform of resolvedConfig.platforms) {
      artifacts.push({
        platform,
        type: "project",
        path: path.join(projectDir, platform === "ios" ? "ios" : "android")
      });
    }
  }

  await copyBuildMetadata(resolvedConfig, projectDir);
  return { projectDir, artifacts, cacheHit };
}

export async function prepareNativeProject(config: ForgeConfig, context: CommandContext, targetDir: string): Promise<string> {
  await validateInput(config.input);
  const resolvedConfig = await resolveRuntimeConfig(config);
  await emptyDir(targetDir);
  await createCapacitorProjectTemplate({ config: resolvedConfig, targetDir });
  await prepareAssets(resolvedConfig, targetDir);
  await packageHtmlApp({
    input: resolvedConfig.input,
    backgroundColor: resolvedConfig.capacitor.backgroundColor,
    webDir: path.join(targetDir, "www"),
    startupSplash: path.join(targetDir, "assets", "splash.png")
  });
  if (!context.dryRun) {
    await run("pnpm", ["install", "--frozen-lockfile=false"], { cwd: targetDir });
    await addPlatforms(resolvedConfig, targetDir);
    await run("pnpm", ["exec", "cap", "copy"], { cwd: targetDir });
    await applyNativeProjectSettings(resolvedConfig, targetDir);
    await tryGenerateAssets(targetDir, context.verbose);
  }
  return targetDir;
}

async function resolveRuntimeConfig(config: ForgeConfig): Promise<ForgeConfig> {
  if (config.capacitor.backgroundColor.toLowerCase() !== "#000000") {
    return config;
  }

  if (config.assets.icon && await pathExists(config.assets.icon)) {
    const backgroundColor = await inferIconBackground(config.assets.icon, config.capacitor.backgroundColor);
    return {
      ...config,
      capacitor: {
        ...config.capacitor,
        backgroundColor
      }
    };
  }

  try {
    const html = await readTextFile(config.input);
    const backgroundColor = inferInitialBackgroundColor(html);
    if (!backgroundColor) return config;
    return {
      ...config,
      capacitor: {
        ...config.capacitor,
        backgroundColor
      }
    };
  } catch {
    return config;
  }
}

async function addPlatforms(config: ForgeConfig, projectDir: string): Promise<void> {
  await Promise.all(config.platforms.map(async (platform) => {
    if (platform === "android") await addAndroid(projectDir);
    if (platform === "ios") await addIos(projectDir);
  }));
}

async function tryGenerateAssets(projectDir: string, verbose = false): Promise<void> {
  try {
    await generateNativeAssets(projectDir);
  } catch (error) {
    if (verbose) throw error;
  }
}

async function copyBuildMetadata(config: ForgeConfig, projectDir: string): Promise<void> {
  const metadataDir = path.join(config.output, "metadata");
  await ensureDir(metadataDir);
  await writeTextFile(path.join(metadataDir, "last-project.txt"), `${projectDir}\n`);
  await copyDir(path.join(projectDir, "capacitor.config.ts"), path.join(metadataDir, "capacitor.config.ts"));
}
