import { cp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureDir, pathExists } from "@kaitoi/forge-shared";

export const skillName = "kaitoi-forge";

export interface InstallSkillOptions {
  /** The project to install into. Defaults to process.cwd(). */
  cwd?: string;
  /** A skills folder to install into instead, for agents that read skills from elsewhere. */
  dir?: string;
  /** Install into ~/.claude/skills, for every project. */
  global?: boolean;
}

export interface InstallSkillResult {
  /** The installed skill folder, which holds SKILL.md. */
  path: string;
  files: string[];
  /** Whether an earlier copy was replaced. */
  replaced: boolean;
}

/**
 * The skill folder shipped in the package. Both src/ and dist/ sit one level below the
 * package root, next to skills/.
 */
export function bundledSkillDir(): string {
  return path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "skills", skillName);
}

/**
 * Copies the skill into a project's .claude/skills folder (or ~/.claude/skills, or `dir`), so
 * coding agents learn how to use Forge. An earlier copy is replaced, so updates apply cleanly.
 */
export async function installSkill(options: InstallSkillOptions = {}): Promise<InstallSkillResult> {
  const skillsDir = options.dir
    ? path.resolve(options.cwd ?? process.cwd(), options.dir)
    : options.global
      ? path.join(os.homedir(), ".claude", "skills")
      : path.join(path.resolve(options.cwd ?? process.cwd()), ".claude", "skills");
  const target = path.join(skillsDir, skillName);
  const replaced = await pathExists(target);

  await rm(target, { recursive: true, force: true });
  await ensureDir(skillsDir);
  await cp(bundledSkillDir(), target, { recursive: true });
  return { path: target, files: await listFiles(target), replaced };
}

async function listFiles(dir: string, prefix = ""): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => entry.isDirectory()
    ? listFiles(path.join(dir, entry.name), `${prefix}${entry.name}/`)
    : [`${prefix}${entry.name}`]));
  return nested.flat().sort();
}
