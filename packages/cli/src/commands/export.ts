import type { Command } from "commander";
import { exportProject } from "../api.js";
import { createSpinner, getContext, getLogger, printJson } from "../context.js";
import { addConfigOptions, collectValues, configOptionsFrom, parsePlatforms, type ConfigFlags } from "../options.js";

interface ExportCommandOptions extends ConfigFlags {
  platform?: string[];
  platforms?: string;
  zip?: boolean;
  template?: string;
}

export function registerExportCommand(program: Command): void {
  addConfigOptions(program.command("export")
    .description("Export a standalone Capacitor project to open in Xcode or Android Studio."))
    .option("--platform <name>", "Platform to include: ios or android. Can be repeated. (default: both)", collectValues, [])
    .option("--platforms <items>", "Comma-separated platforms: ios,android")
    .option("--zip", "Also zip the exported project")
    .option("--template <dir>", "Folder of files to copy over the exported project")
    .action(async (input: string | undefined, options: ExportCommandOptions, command: Command) => {
      const context = getContext(command);
      const logger = getLogger(command);
      const spinner = createSpinner(context, "Exporting native project").start();
      let result;
      try {
        result = await exportProject({
          ...configOptionsFrom(context, input, options, parsePlatforms([...(options.platform ?? []), options.platforms])),
          zip: options.zip,
          template: options.template
        });
      } catch (error) {
        spinner.fail("Export failed");
        throw error;
      }

      if (context.json) {
        printJson({ command: "export", ...result });
        return;
      }
      spinner.succeed("Export complete");
      for (const warning of result.warnings) logger.warn(warning);
      logger.success(`Project: ${result.projectDir}`);
      if (result.archive) logger.success(`Archive: ${result.archive}`);
    });
}
