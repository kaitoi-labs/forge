import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { ForgeError, run, runBuffer } from "@kaitoi/forge-shared";

export interface AndroidDevice {
  serial: string;
  /** "device" when ready; also "offline", "unauthorized" and others. */
  state: string;
  /** The AVD name, for emulators. */
  avd?: string;
}

const commandTimeout = 120_000;
const bootTimeout = 300_000;

/** Parses `adb devices`. */
export function parseAdbDevices(output: string): AndroidDevice[] {
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("List of devices") && !line.startsWith("*"))
    .map((line) => line.split(/\s+/))
    .filter((parts): parts is [string, string, ...string[]] => parts.length >= 2)
    .map(([serial, state]) => ({ serial, state }));
}

export async function listAndroidDevices(adb: string): Promise<AndroidDevice[]> {
  const devices = parseAdbDevices(await run(adb, ["devices"], { timeout: commandTimeout }));
  return Promise.all(devices.map(async (device) => {
    if (!device.serial.startsWith("emulator-") || device.state !== "device") return device;
    const output = await run(adb, ["-s", device.serial, "emu", "avd", "name"], { timeout: commandTimeout }).catch(() => "");
    const avd = output.split(/\r?\n/).map((line) => line.trim()).find((line) => line && line !== "OK");
    return { ...device, avd };
  }));
}

/** The emulator images (AVDs) set up in Android Studio's Device Manager. */
export async function listAvds(emulator: string): Promise<string[]> {
  const output = await run(emulator, ["-list-avds"], { timeout: commandTimeout });
  return output.split(/\r?\n/).map((line) => line.trim()).filter((line) => /^[\w.-]+$/.test(line));
}

/**
 * Picks the device to use. A query matches a serial or an emulator's AVD name. Without one,
 * the first ready device is used.
 */
export function chooseAndroidDevice(devices: AndroidDevice[], query?: string): AndroidDevice | undefined {
  const ready = devices.filter((device) => device.state === "device");
  if (!query) return ready[0];
  const wanted = query.trim().toLowerCase();
  return ready.find((device) => device.serial.toLowerCase() === wanted || device.avd?.toLowerCase() === wanted);
}

/** Starts an emulator in the background, where it keeps running after Forge exits, and waits until it has booted. */
export async function startEmulator(options: { emulator: string; adb: string; avd: string; running: AndroidDevice[] }): Promise<string> {
  const used = new Set(options.running.map((device) => /^emulator-(\d+)$/.exec(device.serial)?.[1]).filter(Boolean).map(Number));
  let port = 5554;
  while (used.has(port)) port += 2;
  const serial = `emulator-${port}`;

  const child = spawn(options.emulator, ["-avd", options.avd, "-port", String(port), "-no-snapshot-save", "-no-boot-anim"], {
    detached: true,
    stdio: "ignore"
  });
  let exited: string | undefined;
  child.on("error", (error) => { exited = error.message; });
  child.on("exit", (code) => { exited = `the emulator exited with code ${code}`; });
  child.unref();

  await waitForAndroidBoot(options.adb, serial, () => exited);
  return serial;
}

export async function waitForAndroidBoot(adb: string, serial: string, failure: () => string | undefined = () => undefined): Promise<void> {
  const deadline = Date.now() + bootTimeout;
  while (Date.now() < deadline) {
    const reason = failure();
    if (reason) {
      throw new ForgeError(`The Android emulator didn't start: ${reason}.`, {
        code: "DEVICE_START_FAILED",
        suggestion: "Open Android Studio's Device Manager and check that the emulator starts there."
      });
    }
    const booted = await run(adb, ["-s", serial, "shell", "getprop", "sys.boot_completed"], { timeout: 15_000 }).catch(() => "");
    if (booted.trim() === "1") return;
    await sleep(2_000);
  }
  throw new ForgeError(`${serial} didn't finish booting within ${bootTimeout / 1000}s.`, { code: "DEVICE_BOOT_TIMEOUT" });
}

/** Installs the APK, replacing an older build, and starts the app fresh. */
export async function installAndLaunchOnAndroid(adb: string, serial: string, apk: string, appId: string): Promise<void> {
  // Right after boot the package manager can still be starting, so the install is retried.
  for (let attempt = 1; ; attempt += 1) {
    try {
      await run(adb, ["-s", serial, "install", "-r", apk], { timeout: commandTimeout });
      break;
    } catch (error) {
      if (attempt >= 3) throw error;
      await sleep(5_000);
    }
  }
  await run(adb, ["-s", serial, "shell", "am", "force-stop", appId], { timeout: commandTimeout });
  let output: string;
  try {
    output = await run(adb, ["-s", serial, "shell", "am", "start", "-W", "-n", `${appId}/.MainActivity`], { timeout: commandTimeout });
  } catch (error) {
    output = error instanceof ForgeError && error.suggestion ? error.suggestion : String(error);
  }
  // `am start` can report an error and still exit with 0.
  if (!/Status:\s*ok/i.test(output) || /^Error/m.test(output)) {
    throw new ForgeError("The app was installed but didn't launch on the Android device.", { code: "LAUNCH_FAILED", suggestion: output.trim() });
  }
}

export async function screenshotAndroid(adb: string, serial: string): Promise<Buffer> {
  return runBuffer(adb, ["-s", serial, "exec-out", "screencap", "-p"], { timeout: commandTimeout });
}

export async function stopEmulator(adb: string, serial: string): Promise<void> {
  await run(adb, ["-s", serial, "emu", "kill"], { timeout: commandTimeout });
}
