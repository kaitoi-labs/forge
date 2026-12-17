import os from "node:os";
import { androidSdkTool, findAndroidSdk } from "@kaitoi/forge-platform-android";
import { detectPackageManager, pathExists, probe, type CommandProbeResult, type DoctorCheck, type ForgePlatform } from "@kaitoi/forge-shared";

export interface DoctorOptions {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  homeDir?: string;
  run?: (command: string, args: string[]) => Promise<CommandProbeResult | undefined>;
}

export interface DoctorReport {
  /** Whether this machine has what each platform needs, and the labels of the checks that failed. */
  platforms: Record<ForgePlatform, { ready: boolean; missing: string[] }>;
  checks: DoctorCheck[];
}

/** Groups the checks by platform. Optional checks never make a platform unready. */
export function summarizeDoctor(checks: DoctorCheck[]): DoctorReport {
  const platforms = Object.fromEntries((["ios", "android"] as const).map((platform) => {
    const missing = checks
      .filter((check) => !check.ok && !check.optional && (!check.platforms || check.platforms.includes(platform)))
      .map((check) => check.label);
    return [platform, { ready: missing.length === 0, missing }];
  })) as DoctorReport["platforms"];
  return { platforms, checks };
}

// Capacitor itself isn't checked: Forge installs it inside every generated project.
export async function runDoctor(options: DoctorOptions = {}): Promise<DoctorCheck[]> {
  const env = options.env ?? process.env;
  const platform = options.platform ?? os.platform();
  const run = options.run ?? ((command, args) => probe(command, args));
  const homeDir = options.homeDir ?? os.homedir();
  const packageManager = detectPackageManager(env);
  const sdk = await findAndroidSdk({ env, platform, homeDir });

  const checks = await Promise.all([
    checkVersion({
      id: "node",
      label: "Node.js",
      command: "node",
      args: ["--version"],
      minimumMajor: 22,
      suggestion: "Install Node.js 22 or newer. Forge follows the repo engine requirement.",
      run
    }),
    checkVersion({
      id: "package-manager",
      label: packageManager,
      command: packageManager,
      args: ["--version"],
      suggestion: packageManager === "pnpm"
        ? "Install pnpm with `corepack enable`, or set FORGE_PACKAGE_MANAGER=npm."
        : "npm comes with Node.js. Reinstall Node.js 22 or newer.",
      run
    }),
    checkVersion({
      id: "java",
      label: "Java JDK",
      command: "java",
      args: ["-version"],
      minimumMajor: 17,
      suggestion: "Install JDK 17 or newer. Android Studio can manage this for most users.",
      platforms: ["android"],
      run
    }),
    checkAndroidSdk(sdk),
    checkAdb(sdk.exists ? androidSdkTool(sdk.path, "adb", platform) : undefined, run)
  ]);

  checks.push(await checkAndroidStudio(platform));

  if (platform === "darwin") {
    checks.push(...await Promise.all([
      checkXcode(run),
      checkXcodeSelect(run),
      checkCommand({
        id: "cocoapods",
        label: "CocoaPods",
        command: "pod",
        args: ["--version"],
        optional: true,
        platforms: ["ios"],
        suggestion: "Optional: Capacitor 8 projects use Swift Package Manager. Install CocoaPods only for plugins that still need it.",
        run
      })
    ]));
  } else {
    checks.push({
      id: "xcode",
      label: "Xcode",
      ok: false,
      platforms: ["ios"],
      message: "iOS builds require macOS with Xcode.",
      suggestion: "Use macOS for iOS builds, or build Android only on this machine."
    });
  }

  return checks;
}

async function checkVersion(options: {
  id: string;
  label: string;
  command: string;
  args: string[];
  minimumMajor?: number;
  suggestion: string;
  platforms?: ForgePlatform[];
  run: (command: string, args: string[]) => Promise<CommandProbeResult | undefined>;
}): Promise<DoctorCheck> {
  const result = await options.run(options.command, options.args);
  const output = firstLine(result);
  if (!result || result.exitCode !== 0 || !output) {
    return { ...missingCheck(options.id, options.label, `${options.label} was not found on PATH.`, options.suggestion), platforms: options.platforms };
  }

  const major = parseMajorVersion(output);
  const ok = options.minimumMajor ? major !== undefined && major >= options.minimumMajor : true;
  return {
    id: options.id,
    label: options.label,
    ok,
    platforms: options.platforms,
    version: output,
    message: ok ? undefined : `${options.label} is too old.`,
    suggestion: ok ? undefined : options.suggestion
  };
}

async function checkCommand(options: {
  id: string;
  label: string;
  command: string;
  args: string[];
  optional?: boolean;
  platforms?: ForgePlatform[];
  suggestion: string;
  run: (command: string, args: string[]) => Promise<CommandProbeResult | undefined>;
}): Promise<DoctorCheck> {
  const result = await options.run(options.command, options.args);
  const output = firstLine(result);
  const ok = Boolean(result && result.exitCode === 0);
  return {
    id: options.id,
    label: options.label,
    ok,
    optional: options.optional,
    platforms: options.platforms,
    version: ok ? output : undefined,
    message: ok ? undefined : `${options.label} was not found or returned an error.`,
    suggestion: ok ? undefined : options.suggestion
  };
}

function checkAndroidSdk(sdk: { path: string; configured: boolean; exists: boolean }): DoctorCheck {
  return {
    id: "android-sdk",
    label: "Android SDK",
    ok: sdk.exists,
    platforms: ["android"],
    version: sdk.exists ? sdk.path : undefined,
    message: sdk.exists
      ? undefined
      : sdk.configured
        ? `ANDROID_HOME points to ${sdk.path}, which doesn't exist.`
        : `No Android SDK at ${sdk.path}, and ANDROID_HOME isn't set.`,
    suggestion: sdk.exists ? undefined : "Install Android Studio and open its SDK Manager once, or set ANDROID_HOME to your SDK path."
  };
}

/** adb is often not on PATH, so the copy in the SDK's platform-tools counts too. */
async function checkAdb(sdkAdb: string | undefined, run: (command: string, args: string[]) => Promise<CommandProbeResult | undefined>): Promise<DoctorCheck> {
  const options = {
    id: "adb",
    label: "Android Debug Bridge",
    args: ["version"],
    platforms: ["android"] satisfies ForgePlatform[],
    suggestion: "Install Android SDK Platform-Tools from Android Studio > SDK Manager.",
    run
  };
  const onPath = await checkCommand({ ...options, command: "adb" });
  if (onPath.ok || !sdkAdb || !(await pathExists(sdkAdb))) return onPath;
  return checkCommand({ ...options, command: sdkAdb });
}

async function checkAndroidStudio(platform: NodeJS.Platform): Promise<DoctorCheck> {
  if (platform !== "darwin") {
    return {
      id: "android-studio",
      label: "Android Studio",
      ok: false,
      optional: true,
      platforms: ["android"],
      message: "Android Studio detection is only implemented for macOS.",
      suggestion: "Optional: Forge builds with Gradle and the Android SDK. Android Studio is only needed to open the project."
    };
  }

  const appPath = "/Applications/Android Studio.app";
  const exists = await pathExists(appPath);
  return {
    id: "android-studio",
    label: "Android Studio",
    ok: exists,
    optional: true,
    platforms: ["android"],
    version: exists ? appPath : undefined,
    message: exists ? undefined : "Android Studio was not found in /Applications.",
    suggestion: exists ? undefined : "Optional: install it from developer.android.com/studio to open the generated Android project."
  };
}

async function checkXcode(run: (command: string, args: string[]) => Promise<CommandProbeResult | undefined>): Promise<DoctorCheck> {
  const result = await run("xcodebuild", ["-version"]);
  const output = result ? compactLines(`${result.stdout}\n${result.stderr}`).slice(0, 2).join(" ") : undefined;
  return {
    id: "xcode",
    label: "Xcode",
    ok: Boolean(result && result.exitCode === 0),
    platforms: ["ios"],
    version: output,
    message: result && result.exitCode === 0 ? undefined : "Xcode command line tools are not ready.",
    suggestion: result && result.exitCode === 0 ? undefined : "Install Xcode from the App Store, open it once, then run `xcode-select --install`."
  };
}

async function checkXcodeSelect(run: (command: string, args: string[]) => Promise<CommandProbeResult | undefined>): Promise<DoctorCheck> {
  const result = await run("xcode-select", ["-p"]);
  const output = firstLine(result);
  return {
    id: "xcode-select",
    label: "Xcode developer directory",
    ok: Boolean(result && result.exitCode === 0 && output),
    platforms: ["ios"],
    version: output,
    message: result && result.exitCode === 0 ? undefined : "No active Xcode developer directory was found.",
    suggestion: result && result.exitCode === 0 ? undefined : "Run `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`."
  };
}

function missingCheck(id: string, label: string, message: string, suggestion: string): DoctorCheck {
  return {
    id,
    label,
    ok: false,
    message,
    suggestion
  };
}

function firstLine(result: CommandProbeResult | undefined): string | undefined {
  if (!result) return undefined;
  return compactLines(`${result.stdout}\n${result.stderr}`)[0];
}

function compactLines(value: string): string[] {
  return value.split("\n").map((line) => line.trim()).filter((line) => Boolean(line) && line !== "undefined");
}

function parseMajorVersion(value: string): number | undefined {
  const match = value.match(/(?:version\s+)?["v]?(\d+)/i);
  return match ? Number(match[1]) : undefined;
}
