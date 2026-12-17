import os from "node:os";
import path from "node:path";
import chokidar from "chokidar";
import { ForgeError, interactiveStdio, run, type CommandContext, type DevOptions, type ForgeConfig, type Logger } from "@kaitoi/forge-shared";
import { packageWebApp, prepareNativeProject } from "./build.js";
import { startDevServer } from "./dev-server.js";
import { inspectLocalAssets } from "./html.js";

const defaultDevPort = 5730;

/**
 * Prepares a dev copy of the native project and runs it on a device or emulator.
 * With live reload (the default), the app loads from a local server and reloads when the
 * input or a file it references changes. Without it, changes are copied into the native
 * project and the app has to be relaunched.
 */
export async function startDev(config: ForgeConfig, context: CommandContext, options: DevOptions = {}, logger?: Logger): Promise<void> {
  const platform = options.platform ?? config.platforms[0];
  if (!platform) throw new ForgeError("No platform to run.", { code: "NO_PLATFORM", suggestion: "Pass --platform ios or --platform android." });

  const liveReload = options.liveReload !== false;
  const projectDir = path.join(config.output, ".forge-dev");
  logger?.info(`Preparing the ${platform} dev project in ${projectDir}`);
  const prepared = await prepareNativeProject(config, context, projectDir, { cleartext: liveReload });
  for (const warning of prepared.warnings) logger?.warn(warning);

  const runArgs = ["run", platform, ...(options.target ? ["--target", options.target] : [])];

  if (options.devServer) {
    const url = new URL(options.devServer);
    const port = url.port || (url.protocol === "https:" ? "443" : "80");
    const args = [...runArgs, "--live-reload", "--host", url.hostname, "--port", port];
    if (url.protocol === "https:") args.push("--https");
    if (!context.dryRun) await run("cap", args, { cwd: projectDir, ...interactiveStdio() });
    return;
  }

  const server = liveReload
    ? await startDevServer({ root: path.join(projectDir, "www"), host: "0.0.0.0", port: options.port ?? defaultDevPort })
    : undefined;

  const watched = new Set([config.input, ...(await inspectLocalAssets(config.input)).localFiles]);
  logger?.info(server
    ? `Serving the app on port ${server.port}. Watching ${watched.size} file(s); the app reloads when one changes.`
    : `Watching ${watched.size} file(s).`);
  const watcher = chokidar.watch([...watched], { ignoreInitial: true });
  let pending: NodeJS.Timeout | undefined;
  watcher.on("all", () => {
    clearTimeout(pending);
    pending = setTimeout(async () => {
      try {
        const packaged = await packageWebApp(prepared.runtime, projectDir);
        for (const warning of packaged.warnings) logger?.warn(warning);
        const added = packaged.localFiles.filter((file) => !watched.has(file));
        for (const file of added) watched.add(file);
        if (added.length > 0) watcher.add(added);
        if (server) {
          server.reload();
          logger?.info("Reloaded the app.");
        } else {
          await run("cap", ["copy", platform], { cwd: projectDir });
          logger?.info("Copied changes into the native project. Relaunch the app to see them.");
        }
      } catch (error) {
        logger?.error(error instanceof Error ? error.message : String(error));
      }
    }, 150);
  });

  try {
    if (context.dryRun) return;
    const args = [...runArgs];
    if (server) args.push("--live-reload", "--host", options.host ?? lanAddress() ?? "localhost", "--port", String(server.port));
    // With --live-reload, `cap run` keeps running until Ctrl+C. Without it, it returns once
    // the app is launched, and Forge keeps watching until Ctrl+C.
    await run("cap", args, { cwd: projectDir, ...interactiveStdio() });
    if (!server) {
      logger?.info("Press Ctrl+C to stop.");
      await new Promise<void>((resolve) => process.once("SIGINT", () => resolve()));
    }
  } finally {
    clearTimeout(pending);
    await watcher.close();
    await server?.close();
  }
}

/** First non-internal IPv4 address, so a physical device on the same network can connect. */
function lanAddress(): string | undefined {
  for (const addresses of Object.values(os.networkInterfaces())) {
    const address = addresses?.find((entry) => entry.family === "IPv4" && !entry.internal);
    if (address) return address.address;
  }
  return undefined;
}
