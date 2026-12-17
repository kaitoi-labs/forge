import pc from "picocolors";
import type { Command } from "commander";
import { doctor } from "../api.js";
import { getContext, printJson } from "../context.js";

export function registerDoctorCommand(program: Command): void {
  program.command("doctor")
    .description("Check the tools iOS and Android builds need, and which platforms can build here.")
    .action(async (_options, command: Command) => {
      const context = getContext(command);
      const report = await doctor();
      if (context.json) {
        printJson({ command: "doctor", ...report });
        return;
      }
      for (const check of report.checks) {
        const symbol = check.ok ? pc.green("✓") : check.optional ? pc.dim("-") : pc.yellow("!");
        console.log(`${symbol} ${check.label}${check.version ? pc.dim(` ${check.version}`) : ""}`);
        if (!check.ok && check.message) console.log(pc.dim(`  ${check.message}`));
        if (!check.ok && check.suggestion) console.log(pc.dim(`  ${check.suggestion}`));
      }
      console.log("");
      for (const [platform, status] of Object.entries(report.platforms)) {
        const name = platform === "ios" ? "iOS" : "Android";
        console.log(status.ready
          ? `${pc.green("✓")} Ready to build ${name} apps`
          : `${pc.yellow("!")} Not ready for ${name}: missing ${status.missing.join(", ")}`);
      }
    });
}
