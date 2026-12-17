import path from "node:path";
import { run, type CommandContext, type ExportOptions, type ForgeConfig } from "@kaitoi/forge-shared";
import { copyCustomTemplate } from "@kaitoi/forge-templates";
import { prepareNativeProject } from "./build.js";

export interface ExportResult {
  projectDir: string;
  archive?: string;
  warnings: string[];
}

export async function exportNativeProject(config: ForgeConfig, context: CommandContext, options: ExportOptions = {}): Promise<ExportResult> {
  const projectDir = path.join(config.output, "native-project");
  const prepared = await prepareNativeProject(config, context, projectDir);
  if (options.template) {
    await copyCustomTemplate(options.template, projectDir);
  }

  if (!options.zip) {
    return { projectDir, warnings: prepared.warnings };
  }

  const archive = path.join(config.output, `${config.appName.replace(/\s+/g, "-").toLowerCase()}-native.zip`);
  await run("zip", ["-qr", archive, "."], { cwd: projectDir });
  return { projectDir, archive, warnings: prepared.warnings };
}
