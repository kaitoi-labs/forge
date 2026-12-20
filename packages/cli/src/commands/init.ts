import path from "node:path";
import { checkbox, confirm, input } from "@inquirer/prompts";
import type { Command } from "commander";
import { ensureDir, pathExists, writeTextFile, type ForgePlatform } from "@kaitoi/forge-shared";
import { getContext, getLogger, printJson } from "../context.js";

interface InitOptions {
  appName?: string;
  appId?: string;
  input?: string;
  output?: string;
  platforms?: string;
  yes?: boolean;
}

export function registerInitCommand(program: Command): void {
  program.command("init")
    .description("Initialize a new Forge project.")
    .option("--app-name <name>", "Application display name")
    .option("--app-id <id>", "Native bundle id")
    .option("--input <path>", "The web app: an HTML file, or a folder with index.html", "./dist")
    .option("--output <path>", "Build output directory", "./build")
    .option("--platforms <items>", "Comma-separated platforms: ios,android")
    .option("-y, --yes", "Use defaults and skip prompts")
    .action(async (options: InitOptions, command) => {
      const context = getContext(command);
      const logger = getLogger(command);
      const interactive = !options.yes && !context.json && process.stdin.isTTY;

      const appName = options.appName ?? (interactive ? await input({ message: "App name", default: "My App" }) : "My App");
      const appDisplayName = interactive ? await input({ message: "Home screen name", default: appName }) : appName;
      const appId = options.appId ?? (interactive ? await input({ message: "Bundle ID", default: "io.kaitoi.app" }) : "io.kaitoi.app");
      const selectedPlatforms = options.platforms
        ? parsePlatforms(options.platforms)
        : interactive
          ? await checkbox<ForgePlatform>({
            message: "Platforms",
            choices: [
              { name: "iOS", value: "ios", checked: true },
              { name: "Android", value: "android", checked: true }
            ]
          })
          : (["ios", "android"] satisfies ForgePlatform[]);
      const icon = interactive ? await input({ message: "App icon", default: "./assets/icon.png" }) : "./assets/icon.png";
      const splash = interactive ? await input({ message: "Splash image", default: "./assets/splash.png" }) : "./assets/splash.png";
      const output = options.output ?? (interactive ? await input({ message: "Output directory", default: "./build" }) : "./build");

      const configPath = path.join(context.cwd, "forge.config.ts");
      if (await pathExists(configPath)) {
        const overwrite = options.yes || (interactive && await confirm({ message: "forge.config.ts exists. Overwrite?", default: false }));
        if (!overwrite) {
          if (context.json) printJson({ command: "init", configFile: configPath, created: false });
          else logger.info("Kept the existing forge.config.ts. Pass --yes to overwrite it.");
          return;
        }
      }

      await ensureDir(path.join(context.cwd, "assets"));
      await writeTextFile(configPath, renderConfig({ appName, appDisplayName, appId, input: options.input ?? "./dist", output, platforms: selectedPlatforms, icon, splash }));
      if (context.json) printJson({ command: "init", configFile: configPath, created: true });
      else logger.success("Created forge.config.ts. Put the app icon and splash image in ./assets.");
    });
}

function parsePlatforms(value: string): ForgePlatform[] {
  return value.split(",").map((item) => item.trim()).filter(Boolean) as ForgePlatform[];
}

function renderConfig(values: { appName: string; appDisplayName: string; appId: string; input: string; output: string; platforms: ForgePlatform[]; icon: string; splash: string }): string {
  return `import { defineConfig } from "@kaitoi/forge";

export default defineConfig({
  appId: ${JSON.stringify(values.appId)},
  appName: ${JSON.stringify(values.appName)},
  appDisplayName: ${JSON.stringify(values.appDisplayName)},
  theme: "system",
  input: ${JSON.stringify(values.input)},
  output: ${JSON.stringify(values.output)},
  platforms: ${JSON.stringify(values.platforms)},
  assets: {
    icon: ${JSON.stringify(values.icon)},
    splash: ${JSON.stringify(values.splash)}
  },
  capacitor: {
    // backgroundColor: "#000000", // optional: launch screen color; defaults to the icon's background
    allowNavigation: []
  },
  plugins: {
    camera: false,
    filesystem: false
  }
});
`;
}
