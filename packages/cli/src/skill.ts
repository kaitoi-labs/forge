import { cp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureDir, pathExists } from "@kaitoi/forge-shared";

export const skillName = "kaitoi-forge";

/**
 * Where agents look for skills, relative to a project or the user's home folder. Claude Code
 * reads .claude/skills; Codex, Gemini CLI and other Agent Skills tools read .agents/skills.
 * OpenCode and GitHub Copilot read both.
 */
const skillFolders = [path.join(".claude", "skills"), path.join(".agents", "skills")];

export interface InstallSkillOptions {
  /** The project to install into. Defaults to process.cwd(). */
  cwd?: string;
  /**
   * One skills folder to install into instead, for agents that read skills from elsewhere.
   * A leading `~` means the home folder, also on Windows shells that don't expand it.
   */
  dir?: string;
  /** Install into ~/.claude/skills and ~/.agents/skills, for every project. */
  global?: boolean;
}

export interface InstallSkillResult {
  /** The first installed skill folder, which holds SKILL.md. */
  path: string;
  /** Every installed skill folder: under .claude/skills and .agents/skills, or under `dir`. */
  paths: string[];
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
 * Copies the skill into a project's .claude/skills and .agents/skills folders (or the same
 * folders in the home folder, or into `dir`), so coding agents learn how to use Forge. Earlier
 * copies are replaced, so updates apply cleanly. Files are copied rather than linked, which
 * Windows only allows with extra permissions.
 */
export async function installSkill(options: InstallSkillOptions = {}): Promise<InstallSkillResult> {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const skillsDirs = options.dir
    ? [path.resolve(cwd, expandHome(options.dir))]
    : skillFolders.map((folder) => path.join(options.global ? os.homedir() : cwd, folder));

  const paths: string[] = [];
  let replaced = false;
  for (const skillsDir of skillsDirs) {
    const target = path.join(skillsDir, skillName);
    replaced ||= await pathExists(target);
    await rm(target, { recursive: true, force: true });
    await ensureDir(skillsDir);
    await cp(bundledSkillDir(), target, { recursive: true });
    paths.push(target);
  }
  return { path: paths[0]!, paths, files: await listFiles(paths[0]!), replaced };
}

/** Expands a leading `~`, which cmd.exe and older PowerShell pass through unexpanded. */
function expandHome(dir: string): string {
  return dir === "~" || dir.startsWith("~/") || dir.startsWith("~\\")
    ? path.join(os.homedir(), dir.slice(1))
    : dir;
}

async function listFiles(dir: string, prefix = ""): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => entry.isDirectory()
    ? listFiles(path.join(dir, entry.name), `${prefix}${entry.name}/`)
    : [`${prefix}${entry.name}`]));
  return nested.flat().sort();
}
