import { run } from "./process.js";

export type PackageManager = "npm" | "pnpm";

/**
 * The package manager that installs Capacitor into generated projects: the one set in
 * FORGE_PACKAGE_MANAGER, else the one that launched Forge (`pnpm exec`, `pnpm dlx`), else npm,
 * which ships with Node. Forge's own tools are then run from the project's node_modules/.bin,
 * so nothing else depends on which one was used.
 */
export function detectPackageManager(env: NodeJS.ProcessEnv = process.env): PackageManager {
  const explicit = env.FORGE_PACKAGE_MANAGER?.trim().toLowerCase();
  if (explicit === "npm" || explicit === "pnpm") return explicit;
  return env.npm_config_user_agent?.startsWith("pnpm/") ? "pnpm" : "npm";
}

export function installCommand(packageManager: PackageManager): { command: string; args: string[] } {
  return packageManager === "pnpm"
    ? { command: "pnpm", args: ["install", "--frozen-lockfile=false"] }
    : { command: "npm", args: ["install", "--no-audit", "--no-fund", "--loglevel=error"] };
}

export async function installProjectDependencies(projectDir: string, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const { command, args } = installCommand(detectPackageManager(env));
  await run(command, args, { cwd: projectDir });
}
