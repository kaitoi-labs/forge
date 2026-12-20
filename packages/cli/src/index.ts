// The library entry: `import { build, preview } from "@kaitoi/forge"`, and the defineConfig
// that forge.config.ts files import. It must not start the CLI.
export { defineConfig } from "@kaitoi/forge-core";
export type { BuildResult, DoctorReport, ExportResult, PreviewResult } from "@kaitoi/forge-core";
export { ForgeError } from "@kaitoi/forge-shared";
export type {
  DoctorCheck,
  ForgeConfig,
  ForgeConfigInput,
  ForgePlatform,
  Logger,
  NativeArtifact,
  NativeTheme,
  PluginCapabilities
} from "@kaitoi/forge-shared";
export {
  build,
  configFileNames,
  doctor,
  exportProject,
  preview,
  resolveConfig,
  type BuildAppOptions,
  type ConfigOptions,
  type ExportProjectOptions,
  type PreviewAppOptions,
  type RunOptions
} from "./api.js";
export { bundledSkillDir, installSkill, skillName, type InstallSkillOptions, type InstallSkillResult } from "./skill.js";
