import path from "node:path";
import { pathExists, run, type NativeArtifact } from "@kaitoi/forge-shared";

export async function addIos(projectDir: string): Promise<void> {
  if (!(await pathExists(path.join(projectDir, "ios")))) {
    await run("cap", ["add", "ios"], { cwd: projectDir });
  }
}

/** Capacitor 8 projects use Swift Package Manager; older CocoaPods projects have a Podfile. */
export async function installPods(projectDir: string): Promise<void> {
  const appDir = path.join(projectDir, "ios", "App");
  if (await pathExists(path.join(appDir, "Podfile"))) {
    await run("pod", ["install"], { cwd: appDir });
  }
}

/** The file to open in Xcode: the workspace for CocoaPods projects, otherwise the project. */
export async function getIosProjectFile(projectDir: string): Promise<string> {
  const appDir = path.join(projectDir, "ios", "App");
  const workspace = path.join(appDir, "App.xcworkspace");
  return await pathExists(workspace) ? workspace : path.join(appDir, "App.xcodeproj");
}

/**
 * Compiles the app for the iOS Simulator. Device and App Store builds need a signing team,
 * so those are made from Xcode (Product > Archive).
 */
export async function buildIosProject(projectDir: string, release = false): Promise<NativeArtifact[]> {
  await installPods(projectDir);
  const appDir = path.join(projectDir, "ios", "App");
  const projectFile = await getIosProjectFile(projectDir);
  const configuration = release ? "Release" : "Debug";
  const derivedDataPath = path.join(projectDir, "ios", "build");

  await run("xcodebuild", [
    projectFile.endsWith(".xcworkspace") ? "-workspace" : "-project", projectFile,
    "-scheme", "App",
    "-configuration", configuration,
    "-destination", "generic/platform=iOS Simulator",
    "-derivedDataPath", derivedDataPath,
    "CODE_SIGNING_ALLOWED=NO",
    "build"
  ], { cwd: appDir });

  return [{
    platform: "ios",
    type: "app",
    path: path.join(derivedDataPath, "Build", "Products", `${configuration}-iphonesimulator`, "App.app")
  }];
}
export * from "./simulators.js";
