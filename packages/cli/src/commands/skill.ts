import type { Command } from "commander";
import { bundledSkillDir, installSkill } from "../skill.js";
import { getContext, getLogger, printJson } from "../context.js";

export function registerSkillCommand(program: Command): void {
  const skill = program.command("skill")
    .description("The agent skill that teaches coding agents to use Forge.");

  skill.command("install")
    .description("Copy the skill into this project's .claude/skills and .agents/skills folders.")
    .option("--global", "Install into ~/.claude/skills and ~/.agents/skills instead, for every project")
    .option("--dir <path>", "Install into this one skills folder instead, for agents that read skills from elsewhere")
    .action(async (options: { global?: boolean; dir?: string }, command: Command) => {
      const context = getContext(command);
      const result = await installSkill({ cwd: context.cwd, dir: options.dir, global: options.global });
      if (context.json) {
        printJson({ command: "skill install", ...result });
        return;
      }
      getLogger(command).success(`${result.replaced ? "Updated" : "Installed"} the kaitoi-forge skill in ${result.paths.join(" and ")}`);
    });

  skill.command("path")
    .description("Print where the skill is inside the installed package.")
    .action((_options, command: Command) => {
      const context = getContext(command);
      if (context.json) {
        printJson({ command: "skill path", path: bundledSkillDir() });
        return;
      }
      console.log(bundledSkillDir());
    });
}
