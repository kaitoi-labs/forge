import type { Command } from "commander";
import { preview } from "../api.js";
import { getContext, getLogger, printJson } from "../context.js";
import { addConfigOptions, configOptionsFrom, parseNumber, parsePlatform, type ConfigFlags } from "../options.js";

interface PreviewCommandOptions extends ConfigFlags {
  platform?: string;
  device?: string;
  screenshot?: string;
  wait?: string;
  shutdown?: boolean;
  clean?: boolean;
  incremental?: boolean;
}

export function registerPreviewCommand(program: Command): void {
  addConfigOptions(program.command("preview")
    .description("Build the app, run it on an iOS simulator or Android emulator, and save a screenshot."))
    .option("--platform <name>", "ios or android (default: the first platform in the config)")
    .option("--device <id>", "Simulator name or UDID, Android serial, or emulator (AVD) name (default: a running one, else one is started)")
    .option("--screenshot <path>", "Where to save the screenshot (default: <output>/preview/<platform>.png)")
    .option("--wait <seconds>", "Seconds to wait after launch before the screenshot (default: 3)")
    .option("--shutdown", "Shut the simulator or emulator down afterwards, if Forge started it")
    .option("--clean", "Clear Forge's cache before building")
    .option("--no-incremental", "Build in a fresh project instead of reusing the cache")
    .action(async (input: string | undefined, options: PreviewCommandOptions, command: Command) => {
      const context = getContext(command);
      const logger = getLogger(command);
      const result = await preview({
        ...configOptionsFrom(context, input, options),
        platform: options.platform ? parsePlatform(options.platform) : undefined,
        device: options.device,
        screenshot: options.screenshot,
        wait: parseNumber("--wait", options.wait),
        shutdown: options.shutdown,
        clean: options.clean,
        incremental: options.incremental,
        logger
      });

      if (context.json) {
        printJson({ command: "preview", ...result });
        return;
      }
      for (const warning of result.build.warnings) logger.warn(warning);
      logger.info(result.device.stopped ? `Shut ${result.device.name} down again.` : `The app is still running on ${result.device.name}.`);
    });
}
