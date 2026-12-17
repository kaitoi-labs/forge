import type { Command } from "commander";
import type { NativeArtifact } from "@kaitoi/forge-shared";
import { build } from "../api.js";
import { createSpinner, getContext, getLogger, printJson } from "../context.js";
import { addConfigOptions, collectValues, configOptionsFrom, parsePlatforms, type ConfigFlags } from "../options.js";

export interface BuildCommandOptions extends ConfigFlags {
  platform?: string[];
  platforms?: string;
  clean?: boolean;
  incremental?: boolean;
  release?: boolean;
  skipNativeBuild?: boolean;
}

export function registerBuildCommand(program: Command): void {
  addConfigOptions(program.command("build")
    .description("Build native iOS and Android apps from a web app."))
    .option("--platform <name>", "Platform to build: ios or android. Can be repeated. (default: both)", collectValues, [])
    .option("--platforms <items>", "Comma-separated platforms: ios,android")
    .option("--clean", "Clear Forge's cache before building")
    .option("--no-incremental", "Build in a fresh project instead of reusing the cache")
    .option("--release", "Build release artifacts where supported")
    .option("--skip-native-build", "Generate the native projects without compiling them")
    .action(async (input: string | undefined, options: BuildCommandOptions, command: Command) => {
      const context = getContext(command);
      const logger = getLogger(command);
      const spinner = createSpinner(context, options.skipNativeBuild ? "Generating native projects" : "Generating and compiling native projects").start();
      let result;
      try {
        result = await build({
          ...configOptionsFrom(context, input, options, parsePlatforms([...(options.platform ?? []), options.platforms])),
          clean: options.clean,
          incremental: options.incremental,
          release: options.release,
          skipNativeBuild: options.skipNativeBuild
        });
      } catch (error) {
        spinner.fail("Build failed");
        throw error;
      }

      if (context.json) {
        printJson({ command: "build", ...result });
        return;
      }
      spinner.succeed(result.cacheHit ? "Reused cached native project" : "Generated native project");
      for (const warning of result.warnings) logger.warn(warning);
      logger.info(`Project: ${result.projectDir}`);
      for (const artifact of result.artifacts) {
        logger.success(`${artifact.platform} ${describeArtifact(artifact.type)}: ${artifact.path}`);
      }
      if (options.skipNativeBuild) {
        logger.info("Native compilation was skipped. Open the projects above in Xcode or Android Studio to run them.");
      }
    });
}

function describeArtifact(type: NativeArtifact["type"]): string {
  if (type === "project") return "project";
  if (type === "app") return "Simulator app";
  return type.toUpperCase();
}
