import os from "node:os";
import path from "node:path";
import { pathExists, probe, type CommandProbeResult, type DoctorCheck } from "@kaitoi/forge-shared";

export interface DoctorOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  run?: (command: string, args: string[]) => Promise<CommandProbeResult | undefined>;
}

export async function runDoctor(options: DoctorOptions = {}): Promise<DoctorCheck[]> {
  const env = options.env ?? process.env;
  const platform = options.platform ?? os.platform();
  const run = options.run ?? ((command, args) => probe(command, args));
  const cwd = options.cwd ?? process.cwd();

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
      id: "pnpm",
      label: "pnpm",
      command: "pnpm",
      args: ["--version"],
      suggestion: "Install pnpm with `corepack enable` or `npm install -g pnpm`.",
      run
    }),
    checkVersion({
      id: "java",
      label: "Java JDK",
      command: "java",
      args: ["-version"],
      minimumMajor: 17,
      suggestion: "Install JDK 17 or newer. Android Studio can manage this for most users.",
      run
    }),
    checkAndroidSdk(env),
    checkCommand({
      id: "adb",
      label: "Android Debug Bridge",
      command: "adb",
      args: ["version"],
      suggestion: "Install Android SDK Platform Tools from Android Studio > SDK Manager, then ensure platform-tools is on PATH.",
      run
    }),
    checkCommand({
      id: "capacitor-cli",
      label: "Capacitor CLI",
      command: "pnpm",
      args: ["exec", "cap", "--version"],
      suggestion: "Run `pnpm install` in this repo or build once so Forge can install Capacitor inside generated projects.",
      run
    }),
    checkCapacitorPackages(cwd)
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
        suggestion: "Install CocoaPods with `sudo gem install cocoapods` if iOS dependency installation fails.",
        run
      })
    ]));
  } else {
    checks.push({
      id: "xcode",
      label: "Xcode",
      ok: false,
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
  run: (command: string, args: string[]) => Promise<CommandProbeResult | undefined>;
}): Promise<DoctorCheck> {
  const result = await options.run(options.command, options.args);
  const output = firstLine(result);
  if (!result || result.exitCode !== 0 || !output) {
    return missingCheck(options.id, options.label, `${options.label} was not found on PATH.`, options.suggestion);
  }

  const major = parseMajorVersion(output);
  const ok = options.minimumMajor ? major !== undefined && major >= options.minimumMajor : true;
  return {
    id: options.id,
    label: options.label,
    ok,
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
    version: ok ? output : undefined,
    message: ok ? undefined : `${options.label} was not found or returned an error.`,
    suggestion: ok ? undefined : options.suggestion
  };
}

async function checkAndroidSdk(env: NodeJS.ProcessEnv): Promise<DoctorCheck> {
  const sdkPath = env.ANDROID_HOME ?? env.ANDROID_SDK_ROOT;
  const exists = sdkPath ? await pathExists(sdkPath) : false;
  return {
    id: "android-sdk",
    label: "Android SDK",
    ok: exists,
    version: sdkPath,
    message: exists ? undefined : "ANDROID_HOME or ANDROID_SDK_ROOT does not point to an SDK directory.",
    suggestion: exists ? undefined : "Install Android Studio, open SDK Manager once, then set ANDROID_HOME to the SDK path."
  };
}

async function checkAndroidStudio(platform: NodeJS.Platform): Promise<DoctorCheck> {
  if (platform !== "darwin") {
    return {
      id: "android-studio",
      label: "Android Studio",
      ok: false,
      message: "Automatic Android Studio detection is currently implemented for macOS.",
      suggestion: "Install Android Studio and use `forge doctor --json` for command-level checks."
    };
  }

  const appPath = "/Applications/Android Studio.app";
  const exists = await pathExists(appPath);
  return {
    id: "android-studio",
    label: "Android Studio",
    ok: exists,
    version: exists ? appPath : undefined,
    message: exists ? undefined : "Android Studio was not found in /Applications.",
    suggestion: exists ? undefined : "Install Android Studio from developer.android.com/studio."
  };
}

async function checkXcode(run: (command: string, args: string[]) => Promise<CommandProbeResult | undefined>): Promise<DoctorCheck> {
  const result = await run("xcodebuild", ["-version"]);
  const output = result ? compactLines(`${result.stdout}\n${result.stderr}`).slice(0, 2).join(" ") : undefined;
  return {
    id: "xcode",
    label: "Xcode",
    ok: Boolean(result && result.exitCode === 0),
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
    version: output,
    message: result && result.exitCode === 0 ? undefined : "No active Xcode developer directory was found.",
    suggestion: result && result.exitCode === 0 ? undefined : "Run `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`."
  };
}

async function checkCapacitorPackages(cwd: string): Promise<DoctorCheck> {
  const packageJsonPath = path.join(cwd, "node_modules", "@capacitor", "core", "package.json");
  const exists = await pathExists(packageJsonPath);
  return {
    id: "capacitor-dependencies",
    label: "Capacitor dependencies",
    ok: exists,
    message: exists ? undefined : "No local @capacitor/core package was found in this working directory.",
    suggestion: exists ? undefined : "This is okay before a build. Forge installs Capacitor inside generated projects automatically."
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
