import path from "node:path";
import { pathExists, run, type NativeArtifact } from "@kaitoi/forge-shared";

export async function addIos(projectDir: string): Promise<void> {
  if (!(await pathExists(path.join(projectDir, "ios")))) {
    await run("pnpm", ["exec", "cap", "add", "ios"], { cwd: projectDir });
  }
}

export async function installPods(projectDir: string): Promise<void> {
  const appDir = path.join(projectDir, "ios", "App");
  if (await pathExists(path.join(appDir, "Podfile"))) {
    await run("pod", ["install"], { cwd: appDir });
  }
}

export async function buildIosProject(projectDir: string): Promise<NativeArtifact[]> {
  await installPods(projectDir);
  return [{
    platform: "ios",
    type: "project",
    path: path.join(projectDir, "ios")
  }];
}
