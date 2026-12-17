import { writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import {
  androidSdkTool,
  chooseAndroidDevice,
  findAndroidSdk,
  installAndLaunchOnAndroid,
  listAndroidDevices,
  listAvds,
  screenshotAndroid,
  startEmulator,
  stopEmulator
} from "@kaitoi/forge-platform-android";
import {
  bootSimulator,
  chooseSimulator,
  installAndLaunchOnSimulator,
  listSimulators,
  screenshotSimulator,
  shutdownSimulator
} from "@kaitoi/forge-platform-ios";
import {
  ensureDir,
  ForgeError,
  pathExists,
  type BuildOptions,
  type CommandContext,
  type ForgeConfig,
  type ForgePlatform,
  type Logger
} from "@kaitoi/forge-shared";
import { buildApp, type BuildResult } from "./build.js";

export interface PreviewOptions {
  /** Defaults to the first platform in the config. */
  platform?: ForgePlatform;
  /** A simulator UDID or name, an Android serial, or an AVD name. Defaults to a running device, else one is started. */
  device?: string;
  /** Where to save the screenshot. Defaults to <output>/preview/<platform>.png. */
  screenshot?: string;
  /** Seconds to wait after launch before the screenshot. Defaults to 3. */
  wait?: number;
  /** Shut the simulator or emulator down afterwards, if Forge started it. */
  shutdown?: boolean;
  build?: Pick<BuildOptions, "clean" | "incremental">;
}

export interface PreviewResult {
  platform: ForgePlatform;
  appId: string;
  /** The app that was installed: an iOS Simulator .app or an Android .apk. */
  app: string;
  device: {
    id: string;
    name: string;
    /** Whether Forge booted it for this preview. */
    started: boolean;
    /** Whether Forge shut it down again (--shutdown). */
    stopped: boolean;
  };
  screenshot: string;
  build: BuildResult;
}

const defaultWaitSeconds = 3;

/** Builds the app, runs it on a simulator or emulator, and saves a screenshot of it. */
export async function previewApp(config: ForgeConfig, context: CommandContext, options: PreviewOptions = {}, logger?: Logger): Promise<PreviewResult> {
  const platform = options.platform ?? config.platforms[0];
  if (!platform) throw new ForgeError("No platform to preview.", { code: "NO_PLATFORM", suggestion: "Pass --platform ios or --platform android." });
  if (platform === "ios" && os.platform() !== "darwin") {
    throw new ForgeError("iOS previews need macOS with Xcode.", { code: "PLATFORM_UNSUPPORTED", suggestion: "Preview on Android instead: --platform android." });
  }

  logger?.info(`Building the ${platform === "ios" ? "iOS Simulator app" : "Android debug app"}`);
  const build = await buildApp({ ...config, platforms: [platform] }, context, { ...options.build, release: false, skipNativeBuild: false });
  const artifact = build.artifacts.find((entry) => entry.platform === platform && (entry.type === "app" || entry.type === "apk"));
  if (!artifact) throw new ForgeError(`The ${platform} build didn't produce an app to install.`, { code: "NO_ARTIFACT" });

  const screenshot = path.resolve(context.cwd, options.screenshot ?? path.join(config.output, "preview", `${platform}.png`));
  await ensureDir(path.dirname(screenshot));
  const wait = (options.wait ?? defaultWaitSeconds) * 1000;
  const run = platform === "ios" ? previewOnSimulator : previewOnAndroid;
  const device = await run({ app: artifact.path, appId: config.appId, query: options.device, screenshot, wait, shutdown: Boolean(options.shutdown), logger });

  logger?.success(`Screenshot: ${screenshot}`);
  return { platform, appId: config.appId, app: artifact.path, device, screenshot, build };
}

interface DeviceRun {
  app: string;
  appId: string;
  query?: string;
  screenshot: string;
  wait: number;
  shutdown: boolean;
  logger?: Logger;
}

async function previewOnSimulator(options: DeviceRun): Promise<PreviewResult["device"]> {
  const simulators = await listSimulators();
  const simulator = chooseSimulator(simulators, options.query);
  if (!simulator) {
    const names = [...new Set(simulators.map((entry) => entry.name))].join(", ");
    throw new ForgeError(options.query ? `No iOS simulator matches "${options.query}".` : "No iPhone simulator is installed.", {
      code: "NO_DEVICE",
      suggestion: names ? `Available simulators: ${names}.` : "Install an iOS simulator runtime in Xcode > Settings > Components."
    });
  }

  options.logger?.info(simulator.state === "Booted" ? `Using ${simulator.name}` : `Booting ${simulator.name}`);
  const started = await bootSimulator(simulator);
  options.logger?.info(`Installing and launching ${options.appId}`);
  await installAndLaunchOnSimulator(simulator.udid, options.app, options.appId);
  await sleep(options.wait);
  await screenshotSimulator(simulator.udid, options.screenshot);

  const stopped = started && options.shutdown;
  if (stopped) await shutdownSimulator(simulator.udid);
  return { id: simulator.udid, name: simulator.name, started, stopped };
}

async function previewOnAndroid(options: DeviceRun): Promise<PreviewResult["device"]> {
  const sdk = await findAndroidSdk();
  if (!sdk.exists) {
    throw new ForgeError(`No Android SDK at ${sdk.path}.`, {
      code: "ANDROID_SDK_NOT_FOUND",
      suggestion: "Install Android Studio and open its SDK Manager once, or set ANDROID_HOME to your SDK path."
    });
  }
  const sdkAdb = androidSdkTool(sdk.path, "adb");
  const adb = await pathExists(sdkAdb) ? sdkAdb : "adb";
  const devices = await listAndroidDevices(adb);
  let device = chooseAndroidDevice(devices, options.query);
  let started = false;

  if (!device) {
    const emulator = androidSdkTool(sdk.path, "emulator");
    const avds = await pathExists(emulator) ? await listAvds(emulator) : [];
    const avd = options.query
      ? avds.find((name) => name.toLowerCase() === options.query?.trim().toLowerCase())
      : avds[0];
    if (!avd) {
      throw new ForgeError(options.query ? `No running device or emulator matches "${options.query}".` : "No Android device is connected and no emulator is set up.", {
        code: "NO_DEVICE",
        suggestion: avds.length > 0
          ? `Emulators: ${avds.join(", ")}.`
          : "Create an emulator in Android Studio > Device Manager, or connect a device with USB debugging on."
      });
    }
    options.logger?.info(`Starting the ${avd} emulator`);
    const serial = await startEmulator({ emulator, adb, avd, running: devices });
    device = { serial, state: "device", avd };
    started = true;
  } else {
    options.logger?.info(`Using ${device.avd ?? device.serial}`);
  }

  options.logger?.info(`Installing and launching ${options.appId}`);
  await installAndLaunchOnAndroid(adb, device.serial, options.app, options.appId);
  await sleep(options.wait);
  await writeFile(options.screenshot, await screenshotAndroid(adb, device.serial));

  const stopped = started && options.shutdown;
  if (stopped) await stopEmulator(adb, device.serial);
  return { id: device.serial, name: device.avd ?? device.serial, started, stopped };
}
