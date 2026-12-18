import { execFile } from "node:child_process";
import { mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { resolveConfig } from "../packages/cli/src/api.js";
import type { BuildCommandOptions } from "../packages/cli/src/commands/build.js";
import { configOptionsFrom } from "../packages/cli/src/options.js";
import { createProgram } from "../packages/cli/src/program.js";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const execFileAsync = promisify(execFile);
const tsx = path.join(repoRoot, "node_modules", ".bin", "tsx");
const bin = path.join(repoRoot, "packages", "cli", "src", "bin.ts");

/** Runs the CLI and returns its exit code and output, without throwing on failure. */
async function forge(args: string[], cwd = repoRoot, env?: NodeJS.ProcessEnv): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(tsx, [bin, ...args], { cwd, env: env && { ...process.env, ...env } });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const failure = error as { code?: number; stdout?: string; stderr?: string };
    return { code: failure.code ?? 1, stdout: failure.stdout ?? "", stderr: failure.stderr ?? "" };
  }
}

describe("cli entry", () => {
  // Package managers run bins through symlinks, and paths can contain spaces. An entry
  // guard comparing import.meta.url with process.argv[1] made the CLI do nothing there.
  it("runs when reached through a symlink in a path with a space", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "forge bin "));
    const link = path.join(dir, "forge.ts");
    await symlink(bin, link);

    const { stdout } = await execFileAsync(tsx, [link, "--version"], { cwd: repoRoot });

    expect(stdout.trim()).toMatch(/^\d+\.\d+\.\d+$/);
  }, 30_000);
});

describe("--json", () => {
  it("reports a failure as JSON on stdout, with its code and suggestion", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "forge-json-"));

    const result = await forge(["--cwd", dir, "build", "--json", "--input", "missing-dist"]);

    expect(result.code).toBe(1);
    const output = JSON.parse(result.stdout);
    expect(output).toMatchObject({ ok: false, error: { code: "INPUT_NOT_FOUND" } });
    expect(output.error.message).toContain("missing-dist");
    expect(output.error.suggestion).toContain("dist");
  }, 30_000);

  it("reports a usage error as JSON too", async () => {
    const result = await forge(["build", "--json", "--no-such-flag"]);

    expect(result.code).toBe(1);
    expect(JSON.parse(result.stdout)).toMatchObject({ ok: false, error: { code: "INVALID_USAGE" } });
  }, 30_000);

  it("installs the skill for Claude Code and for agents that read .agents/skills, and says where", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "forge-skill-"));

    const result = await forge(["--cwd", dir, "skill", "install", "--json"]);

    expect(result.code).toBe(0);
    const output = JSON.parse(result.stdout);
    const paths = [path.join(dir, ".claude", "skills", "kaitoi-forge"), path.join(dir, ".agents", "skills", "kaitoi-forge")];
    expect(output).toMatchObject({ ok: true, command: "skill install", path: paths[0], paths, replaced: false });
    expect(output.files).toContain("SKILL.md");
    for (const installed of paths) {
      expect(await readFile(path.join(installed, "SKILL.md"), "utf8")).toMatch(/^---\r?\nname: kaitoi-forge\r?\n/);
    }
  }, 30_000);

  // os.homedir() reads HOME on macOS and Linux and USERPROFILE on Windows.
  it("installs the skill into the home folder with --global", async () => {
    const home = await mkdtemp(path.join(os.tmpdir(), "forge-home-"));

    const result = await forge(["skill", "install", "--global", "--json"], repoRoot, { HOME: home, USERPROFILE: home });

    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout).paths).toEqual([
      path.join(home, ".claude", "skills", "kaitoi-forge"),
      path.join(home, ".agents", "skills", "kaitoi-forge")
    ]);
  }, 30_000);

  it("expands ~ in --dir, which Windows shells pass through, and replaces an earlier copy", async () => {
    const home = await mkdtemp(path.join(os.tmpdir(), "forge-home-"));
    const env = { HOME: home, USERPROFILE: home };

    await forge(["skill", "install", "--dir", "~/custom-skills", "--json"], repoRoot, env);
    const result = await forge(["skill", "install", "--dir", "~/custom-skills", "--json"], repoRoot, env);

    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ paths: [path.join(home, "custom-skills", "kaitoi-forge")], replaced: true });
  }, 30_000);
});

describe("config flags", () => {
  async function parse(args: string[]): Promise<{ input?: string; options: BuildCommandOptions }> {
    const program = createProgram();
    const build = program.commands.find((command) => command.name() === "build");
    let captured: { input?: string; options: BuildCommandOptions } | undefined;
    build?.action((input: string | undefined, options: BuildCommandOptions) => {
      captured = { input, options };
    });
    await program.parseAsync(["node", "forge", "build", ...args]);
    return captured as { input?: string; options: BuildCommandOptions };
  }

  it("lets forge.config.ts set the theme when --theme isn't passed", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "forge-theme-"));
    await writeFile(path.join(dir, "forge.config.ts"), 'export default { appId: "io.kaitoi.theme", appName: "Theme", theme: "dark" };\n', "utf8");
    const { input, options } = await parse(["index.html"]);

    const config = await resolveConfig(configOptionsFrom({ cwd: dir, json: false }, input, options));

    expect(config.theme).toBe("dark");
    expect(config.input).toBe(path.join(dir, "index.html"));
  });

  it("still lets --theme override the config", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "forge-theme-"));
    await writeFile(path.join(dir, "forge.config.ts"), 'export default { appId: "io.kaitoi.theme", appName: "Theme", theme: "dark" };\n', "utf8");
    const { input, options } = await parse(["--theme", "light"]);

    const config = await resolveConfig(configOptionsFrom({ cwd: dir, json: false }, input, options));

    expect(config.theme).toBe("light");
  });
});
