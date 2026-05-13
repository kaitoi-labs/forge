import ora from "ora";
import type { Command } from "commander";
import { exportNativeProject, loadConfig } from "@kaitoi/forge-core";
import { getContext, getLogger } from "../context.js";

export function registerExportCommand(program: Command): void {
  program.command("export")
    .description("Export raw native Capacitor projects.")
    .option("-c, --config <path>", "Config file", "forge.config.ts")
    .option("--zip", "Zip exported project")
    .option("--template <dir>", "Custom template directory")
    .action(async (options, command) => {
      const context = getContext(command);
      const logger = getLogger(command);
      const spinner = ora("Exporting native project").start();
      const config = await loadConfig({ cwd: context.cwd, configFile: options.config });
      const result = await exportNativeProject(config, context, options);
      spinner.succeed("Export complete");
      logger.success(`Project: ${result.projectDir}`);
      if (result.archive) logger.success(`Archive: ${result.archive}`);
    });
}
