import pc from "picocolors";
import type { Command } from "commander";
import { runDoctor } from "@kaitoi/forge-core";

export function registerDoctorCommand(program: Command): void {
  program.command("doctor")
    .description("Check local native build environment.")
    .option("--json", "Print machine-readable JSON")
    .action(async (options, command) => {
      const globalOptions = (command.parent?.opts() ?? {}) as { cwd?: string };
      const checks = await runDoctor({ cwd: globalOptions.cwd });
      if (options.json) {
        console.log(JSON.stringify({ checks }, null, 2));
        return;
      }
      for (const check of checks) {
        const symbol = check.ok ? pc.green("✓") : pc.yellow("!");
        console.log(`${symbol} ${check.label}${check.version ? pc.dim(` ${check.version}`) : ""}`);
        if (!check.ok && check.message) console.log(pc.dim(`  ${check.message}`));
        if (!check.ok && check.suggestion) console.log(pc.dim(`  ${check.suggestion}`));
      }
    });
}
