import path from "node:path";
import chokidar from "chokidar";
import { run, type CommandContext, type DevOptions, type ForgeConfig } from "@kaitoi/forge-shared";
import { prepareNativeProject } from "./build.js";
import { packageHtmlApp } from "./html.js";

export async function startDev(config: ForgeConfig, context: CommandContext, options: DevOptions = {}): Promise<void> {
  const projectDir = path.join(config.output, ".forge-dev");
  await prepareNativeProject(config, context, projectDir);

  const watcher = chokidar.watch(config.input, { ignoreInitial: true });
  watcher.on("all", async () => {
    await packageHtmlApp({ input: config.input, webDir: path.join(projectDir, "www") });
    await run("pnpm", ["exec", "cap", "copy"], { cwd: projectDir });
  });

  const platform = options.platform ?? config.platforms[0];
  if (platform && !context.dryRun) {
    await run("pnpm", ["exec", "cap", "run", platform, "--livereload"], { cwd: projectDir, stdio: "inherit" });
  }
}
