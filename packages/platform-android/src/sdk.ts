import os from "node:os";
import path from "node:path";
import { pathExists } from "@kaitoi/forge-shared";

export interface AndroidSdkLocation {
  /** ANDROID_HOME or ANDROID_SDK_ROOT when set, else the default location for this OS. */
  path: string;
  /** Whether the path came from ANDROID_HOME or ANDROID_SDK_ROOT. */
  configured: boolean;
  exists: boolean;
}

export interface AndroidSdkOptions {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  homeDir?: string;
}

export async function findAndroidSdk(options: AndroidSdkOptions = {}): Promise<AndroidSdkLocation> {
  const env = options.env ?? process.env;
  const platform = options.platform ?? os.platform();
  const homeDir = options.homeDir ?? os.homedir();
  const configured = env.ANDROID_HOME ?? env.ANDROID_SDK_ROOT;
  // Capacitor writes this default into local.properties when ANDROID_HOME is unset.
  const defaultPath = platform === "darwin"
    ? path.join(homeDir, "Library", "Android", "sdk")
    : platform === "win32"
      ? path.join(env.LOCALAPPDATA ?? path.join(homeDir, "AppData", "Local"), "Android", "Sdk")
      : path.join(homeDir, "Android", "Sdk");
  const sdkPath = configured ?? defaultPath;
  return { path: sdkPath, configured: Boolean(configured), exists: await pathExists(sdkPath) };
}

/** The path of an SDK tool. adb is in platform-tools and the emulator in emulator/. */
export function androidSdkTool(sdkPath: string, tool: "adb" | "emulator", platform: NodeJS.Platform = os.platform()): string {
  const file = platform === "win32" ? `${tool}.exe` : tool;
  return path.join(sdkPath, tool === "adb" ? "platform-tools" : "emulator", file);
}
