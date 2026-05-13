import ora from "ora";
import type { Command } from "commander";
import { loadConfig, startDev } from "@kaitoi/forge-core";
import { getContext } from "../context.js";

export function registerDevCommand(program: Command): void {
  program.command("dev")
    .description("Watch local HTML/assets and sync changes to a device or emulator.")
    .option("-c, --config <path>", "Config file", "forge.config.ts")
    .option("--platform <platform>", "Platform to run")
    .option("--dev-server <url>", "Use an existing local dev server")
    .option("--no-live-reload", "Disable live reload")
    .action(async (options, command) => {
      const context = getContext(command);
      const spinner = ora("Starting Forge dev mode").start();
      const config = await loadConfig({ cwd: context.cwd, configFile: options.config });
      spinner.succeed("Native dev project ready");
      await startDev(config, context, options);
    });
}
