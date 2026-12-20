// Installs the packed @kaitoi/forge tarball with npm, the way users get it, and checks the CLI
// (run through the bin link npm creates), the bundled skill, the code API and the README.
// CI runs it on Linux, macOS and Windows, so it uses Node rather than shell commands.
//
//   node scripts/package-smoke-test.mjs <folder holding kaitoi-forge-<version>.tgz>
import { execFileSync, execSync } from "node:child_process";
import console from "node:console";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";

const packDir = path.resolve(process.argv[2] ?? ".");
const tarball = readdirSync(packDir).find((file) => /^kaitoi-forge-.+\.tgz$/.test(file));
if (!tarball) {
  console.error(`No kaitoi-forge-<version>.tgz in ${packDir}`);
  process.exit(1);
}
const version = tarball.slice("kaitoi-forge-".length, -".tgz".length);
const consumer = mkdtempSync(path.join(os.tmpdir(), "forge-consumer-"));

/** Runs a command in the consumer project through the shell, as a user would: npm and npx are .cmd scripts on Windows. */
function sh(command) {
  return execSync(command, { cwd: consumer, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
}

/** Runs the installed CLI with Node directly, so arguments such as ~ reach it unexpanded on every OS. */
function forge(args, env = {}) {
  const bin = path.join(consumer, "node_modules", "@kaitoi", "forge", "dist", "bin.js");
  return execFileSync(process.execPath, [bin, ...args], { cwd: consumer, encoding: "utf8", env: { ...process.env, ...env } }).trim();
}

function check(condition, message) {
  console.log(`${condition ? "ok  " : "FAIL"} ${message}`);
  if (!condition) process.exitCode = 1;
}

sh("npm init -y");
sh(`npm install --no-audit --no-fund "${path.join(packDir, tarball)}"`);

for (const name of ["@kaitoi/forge", "forge", "kaitoi-forge"]) {
  check(sh(`npx --offline ${name} --version`) === version, `${name} prints ${version}`);
}
forge(["init", "--yes", "--json"]);
check(readFileSync(path.join(consumer, "forge.config.ts"), "utf8").includes('from "@kaitoi/forge"'), "init writes the scoped config import");
check(existsSync(path.join(sh("npx --offline @kaitoi/forge skill path"), "SKILL.md")), "skill path points at the bundled SKILL.md");

const missing = execFileSync(process.execPath, [
  "--input-type=module",
  "-e",
  "import * as forge from '@kaitoi/forge'; console.log(['build', 'preview', 'doctor', 'resolveConfig', 'installSkill'].filter((name) => typeof forge[name] !== 'function').join(' '))"
], { cwd: consumer, encoding: "utf8" }).trim();
check(missing === "", `the code API exports build, preview, doctor, resolveConfig and installSkill${missing ? ` (missing: ${missing})` : ""}`);

// npm resolves relative README links from packages/cli, so the packed README must use absolute ones.
const readme = readFileSync(path.join(consumer, "node_modules", "@kaitoi", "forge", "README.md"), "utf8");
check(readme.includes("https://github.com/kaitoi-labs/forge/blob/main/"), "README links to the renamed repository");
const relative = readme.match(/(?<!!)\[[^\]]*\]\((?![a-z][a-z0-9+.-]*:|#)[^)\s]+\)/gi);
check(!relative, `the README has no relative links${relative ? `: ${relative.join(", ")}` : ""}`);

// A throwaway home folder. os.homedir() reads HOME on macOS and Linux, USERPROFILE on Windows.
const home = mkdtempSync(path.join(os.tmpdir(), "forge-home-"));
const homeEnv = { HOME: home, USERPROFILE: home };
forge(["skill", "install", "--global"], homeEnv);
for (const folder of [".claude", ".agents"]) {
  check(existsSync(path.join(home, folder, "skills", "kaitoi-forge", "SKILL.md")), `skill install --global writes ~/${folder}/skills/kaitoi-forge`);
}
forge(["skill", "install", "--dir", "~/custom-skills"], homeEnv);
check(existsSync(path.join(home, "custom-skills", "kaitoi-forge", "SKILL.md")), "skill install --dir expands ~");
