import { ForgeError, run } from "@kaitoi/forge-shared";

export interface Simulator {
  udid: string;
  name: string;
  /** For example "Booted" or "Shutdown". */
  state: string;
  /** The runtime identifier, for example com.apple.CoreSimulator.SimRuntime.iOS-26-1. */
  runtime: string;
  /** For example com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro. Names can be anything. */
  deviceType?: string;
}

const bootTimeout = 300_000;
const commandTimeout = 120_000;

/** Parses `xcrun simctl list devices available --json`, keeping iOS simulators only. */
export function parseSimulators(json: string): Simulator[] {
  const parsed = JSON.parse(json) as {
    devices?: Record<string, Array<{ udid: string; name: string; state: string; isAvailable?: boolean; deviceTypeIdentifier?: string }>>;
  };
  return Object.entries(parsed.devices ?? {})
    .filter(([runtime]) => /\.iOS-\d/.test(runtime))
    .flatMap(([runtime, devices]) => devices
      .filter((device) => device.isAvailable !== false)
      .map((device) => ({ udid: device.udid, name: device.name, state: device.state, runtime, deviceType: device.deviceTypeIdentifier })));
}

export async function listSimulators(): Promise<Simulator[]> {
  return parseSimulators(await run("xcrun", ["simctl", "list", "devices", "available", "--json"], { timeout: commandTimeout }));
}

/**
 * Picks the simulator to use. A query matches a UDID or a name, case-insensitively, preferring
 * a booted match and then the newest iOS. Without one, a booted iPhone is reused, else a stock
 * iPhone on the newest iOS: renamed simulators are usually set up for something specific.
 */
export function chooseSimulator(simulators: Simulator[], query?: string): Simulator | undefined {
  const ordered = [...simulators].sort((a, b) => Number(isBooted(b)) - Number(isBooted(a)) || compareRuntimes(b.runtime, a.runtime));
  if (query) {
    const wanted = query.trim().toLowerCase();
    return ordered.find((simulator) => simulator.udid.toLowerCase() === wanted || simulator.name.toLowerCase() === wanted);
  }
  const iphones = ordered.filter(isIphone);
  return iphones.find(isBooted) ?? iphones.find((simulator) => simulator.name.startsWith("iPhone")) ?? iphones[0];
}

function isIphone(simulator: Simulator): boolean {
  return simulator.deviceType ? /\.iPhone-/.test(simulator.deviceType) : simulator.name.startsWith("iPhone");
}

/** Boots the simulator if needed and waits until it has finished booting. Returns whether it was booted here. */
export async function bootSimulator(simulator: Simulator): Promise<boolean> {
  const started = !isBooted(simulator);
  if (started) {
    await run("xcrun", ["simctl", "boot", simulator.udid], { timeout: commandTimeout });
  }
  await run("xcrun", ["simctl", "bootstatus", simulator.udid, "-b"], { timeout: bootTimeout });
  return started;
}

/** Installs the app and starts it fresh, so a running copy doesn't keep showing an old build. */
export async function installAndLaunchOnSimulator(udid: string, appPath: string, bundleId: string): Promise<void> {
  await run("xcrun", ["simctl", "install", udid, appPath], { timeout: commandTimeout });
  await run("xcrun", ["simctl", "terminate", udid, bundleId], { timeout: commandTimeout }).catch(() => undefined);
  try {
    await run("xcrun", ["simctl", "launch", udid, bundleId], { timeout: commandTimeout });
  } catch (error) {
    throw new ForgeError(`The app was installed but didn't launch on the simulator.`, {
      code: "LAUNCH_FAILED",
      suggestion: error instanceof ForgeError ? error.suggestion : undefined,
      cause: error
    });
  }
}

export async function screenshotSimulator(udid: string, file: string): Promise<void> {
  await run("xcrun", ["simctl", "io", udid, "screenshot", "--type=png", file], { timeout: commandTimeout });
}

export async function shutdownSimulator(udid: string): Promise<void> {
  await run("xcrun", ["simctl", "shutdown", udid], { timeout: commandTimeout });
}

function isBooted(simulator: Simulator): boolean {
  return simulator.state === "Booted";
}

function compareRuntimes(a: string, b: string): number {
  const version = (runtime: string) => (/\.iOS-([\d-]+)$/.exec(runtime)?.[1] ?? "0").split("-").map(Number);
  const [left, right] = [version(a), version(b)];
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}
