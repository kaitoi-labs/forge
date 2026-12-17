import path from "node:path";
import { pathExists, run, type NativeArtifact } from "@kaitoi/forge-shared";

export async function addAndroid(projectDir: string): Promise<void> {
  if (!(await pathExists(path.join(projectDir, "android")))) {
    await run("cap", ["add", "android"], { cwd: projectDir });
  }
}

export async function buildAndroid(projectDir: string, release = false): Promise<NativeArtifact[]> {
  const androidDir = path.join(projectDir, "android");
  const task = release ? "bundleRelease" : "assembleDebug";
  await run("./gradlew", [task], { cwd: androidDir });
  return [{
    platform: "android",
    type: release ? "aab" : "apk",
    path: release
      ? path.join(androidDir, "app/build/outputs/bundle/release/app-release.aab")
      : path.join(androidDir, "app/build/outputs/apk/debug/app-debug.apk")
  }];
}
export * from "./devices.js";
export * from "./sdk.js";
