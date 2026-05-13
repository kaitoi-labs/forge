#!/usr/bin/env node
import { Command } from "commander";
import pc from "picocolors";
export { defineConfig } from "@kaitoi/forge-core";
import { registerBuildCommand } from "./commands/build.js";
import { registerDevCommand } from "./commands/dev.js";
import { registerDoctorCommand } from "./commands/doctor.js";
import { registerExportCommand } from "./commands/export.js";
import { registerInitCommand } from "./commands/init.js";

const program = new Command();

program
  .name("forge")
  .description("Package exported HTML apps as native iOS and Android apps.")
  .version("0.1.0")
  .option("--cwd <dir>", "Working directory", process.cwd())
  .option("--verbose", "Print verbose logs")
  .showHelpAfterError();

registerInitCommand(program);
registerBuildCommand(program);
registerDevCommand(program);
registerDoctorCommand(program);
registerExportCommand(program);

program.exitOverride();

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    await program.parseAsync(process.argv);
  } catch (error) {
    const err = error as Error & { code?: string; suggestion?: string };
    if (err.code === "commander.helpDisplayed" || err.code === "commander.version") process.exit(0);
    console.error(`${pc.red("✖")} ${err.message}`);
    if (err.suggestion) console.error(pc.dim(err.suggestion));
    process.exit(1);
  }
}
