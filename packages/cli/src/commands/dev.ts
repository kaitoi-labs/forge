import type { Command } from "commander";
import { startDev } from "@kaitoi/forge-core";
import type { Logger } from "@kaitoi/forge-shared";
import { resolveConfig } from "../api.js";
import { getContext, getLogger } from "../context.js";
import { addConfigOptions, configOptionsFrom, parseNumber, parsePlatform, type ConfigFlags } from "../options.js";

interface DevCommandOptions extends ConfigFlags {
  platform?: string;
  devServer?: string;
  liveReload: boolean;
  host?: string;
  port?: string;
  target?: string;
}

export function registerDevCommand(program: Command): void {
  addConfigOptions(program.command("dev")
    .description("Run the app on a device or emulator and reload it when the web app changes."))
    .option("--platform <platform>", "Platform to run: ios or android (default: first in config)")
    .option("--dev-server <url>", "Load the app from your own running dev server instead")
    .option("--no-live-reload", "Copy changes into the native project instead; relaunch the app to see them")
    .option("--host <host>", "Address the device uses to reach this computer (default: its LAN address)")
    .option("--port <port>", "Port for Forge's live reload server (default: 5730)")
    .option("--target <id>", "Device or simulator id to run on; list them with `npx cap run <platform> --list`")
    .action(async (input: string | undefined, options: DevCommandOptions, command: Command) => {
      const context = getContext(command);
      const config = await resolveConfig(configOptionsFrom(context, input, options));
      await startDev(config, context, {
        platform: options.platform ? parsePlatform(options.platform) : undefined,
        devServer: options.devServer,
        liveReload: options.liveReload,
        host: options.host,
        port: parseNumber("--port", options.port),
        target: options.target
      }, context.json ? jsonLinesLogger : getLogger(command));
    });
}

/** `dev` keeps running, so with --json it prints one JSON event per line instead of one result. */
const jsonLinesLogger: Logger = {
  info: (message) => emit("info", message),
  success: (message) => emit("info", message),
  warn: (message) => emit("warning", message),
  error: (message) => emit("error", message),
  detail() {}
};

function emit(event: string, message: string): void {
  process.stdout.write(`${JSON.stringify({ event, message })}\n`);
}
