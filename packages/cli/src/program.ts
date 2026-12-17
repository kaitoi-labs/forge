import { createRequire } from "node:module";
import { Command } from "commander";
import { setProcessOutputStreaming } from "@kaitoi/forge-shared";
import { registerBuildCommand } from "./commands/build.js";
import { registerDevCommand } from "./commands/dev.js";
import { registerDoctorCommand } from "./commands/doctor.js";
import { registerExportCommand } from "./commands/export.js";
import { registerInitCommand } from "./commands/init.js";
import { registerPreviewCommand } from "./commands/preview.js";
import { registerSkillCommand } from "./commands/skill.js";

const { version } = createRequire(import.meta.url)("../package.json") as { version: string };

export function createProgram(): Command {
  const program = new Command();

  program
    .name("forge")
    .description("Turn a web app into native iOS and Android apps.")
    .version(version)
    .option("--cwd <dir>", "Working directory", process.cwd())
    .option("--verbose", "Show the output of every command Forge runs")
    .option("--json", "Print the result as JSON on stdout, for scripts and agents")
    .showHelpAfterError()
    .exitOverride()
    .hook("preAction", (_program, action) => {
      const options = action.optsWithGlobals<{ verbose?: boolean; json?: boolean }>();
      setProcessOutputStreaming(Boolean(options.verbose), { toStderr: Boolean(options.json) });
    });

  registerInitCommand(program);
  registerBuildCommand(program);
  registerPreviewCommand(program);
  registerDevCommand(program);
  registerDoctorCommand(program);
  registerExportCommand(program);
  registerSkillCommand(program);

  return program;
}
