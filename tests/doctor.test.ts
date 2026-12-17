import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runDoctor, summarizeDoctor } from "@kaitoi/forge-core";
import type { CommandProbeResult } from "@kaitoi/forge-shared";

describe("doctor", () => {
  it("reads versions from stdout and stderr", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "forge-doctor-"));
    const sdk = path.join(dir, "android-sdk");
    await mkdir(sdk, { recursive: true });

    const checks = await runDoctor({
      env: { ANDROID_HOME: sdk },
      platform: "linux",
      homeDir: dir,
      run: async (command, args) => commandOutput(command, args)
    });

    expect(checks.find((check) => check.id === "node")?.ok).toBe(true);
    expect(checks.find((check) => check.id === "java")?.version).toContain("17.0.12");
    expect(checks.find((check) => check.id === "android-sdk")?.ok).toBe(true);
    expect(checks.find((check) => check.id === "xcode")?.ok).toBe(false);
  });

  it("flags old Node versions with an actionable suggestion", async () => {
    const checks = await runDoctor({
      env: {},
      platform: "linux",
      run: async (command) => command === "node"
        ? { stdout: "v20.0.0", stderr: "", exitCode: 0 }
        : undefined
    });

    const node = checks.find((check) => check.id === "node");
    expect(node?.ok).toBe(false);
    expect(node?.suggestion).toContain("Node.js 22");
  });

  it("finds the Android SDK at its default location when ANDROID_HOME is unset", async () => {
    const home = await mkdtemp(path.join(os.tmpdir(), "forge-doctor-home-"));
    const sdk = path.join(home, "Library", "Android", "sdk");
    await mkdir(sdk, { recursive: true });

    const checks = await runDoctor({ env: {}, platform: "darwin", homeDir: home, run: async (command, args) => commandOutput(command, args) });

    const check = checks.find((entry) => entry.id === "android-sdk");
    expect(check?.ok).toBe(true);
    expect(check?.version).toBe(sdk);
  });

  it("says which platforms can build, ignoring optional tools", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "forge-doctor-"));
    const sdk = path.join(dir, "android-sdk");
    await mkdir(sdk, { recursive: true });

    const report = summarizeDoctor(await runDoctor({ env: { ANDROID_HOME: sdk }, platform: "linux", homeDir: dir, run: async (command, args) => commandOutput(command, args) }));

    expect(report.platforms.android).toEqual({ ready: true, missing: [] });
    expect(report.platforms.ios).toEqual({ ready: false, missing: ["Xcode"] });
  });

  it("checks the package manager Forge will use", async () => {
    const checks = await runDoctor({ env: { npm_config_user_agent: "pnpm/11.0.9" }, platform: "linux", run: async (command, args) => commandOutput(command, args) });

    expect(checks.find((check) => check.id === "package-manager")).toMatchObject({ label: "pnpm", ok: true, version: "11.0.9" });
  });

  it("finds adb in the SDK when it isn't on PATH", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "forge-doctor-"));
    const sdk = path.join(dir, "android-sdk");
    const adb = path.join(sdk, "platform-tools", "adb");
    await mkdir(path.dirname(adb), { recursive: true });
    await writeFile(adb, "", "utf8");

    const checks = await runDoctor({
      env: { ANDROID_HOME: sdk },
      platform: "linux",
      run: async (command, args) => command === adb ? { stdout: "Android Debug Bridge version 1.0.41", stderr: "", exitCode: 0 } : command === "adb" ? undefined : commandOutput(command, args)
    });

    expect(checks.find((check) => check.id === "adb")).toMatchObject({ ok: true, version: "Android Debug Bridge version 1.0.41" });
  });

  it("doesn't count Capacitor, CocoaPods or Android Studio against the environment", async () => {
    const home = await mkdtemp(path.join(os.tmpdir(), "forge-doctor-home-"));
    const checks = await runDoctor({ env: {}, platform: "darwin", homeDir: home, run: async (command, args) => commandOutput(command, args) });

    expect(checks.some((check) => check.id.startsWith("capacitor"))).toBe(false);
    expect(checks.find((check) => check.id === "cocoapods")).toMatchObject({ ok: false, optional: true });
    expect(checks.find((check) => check.id === "android-studio")?.optional).toBe(true);
  });
});

function commandOutput(command: string, args: string[]): CommandProbeResult | undefined {
  const key = `${command} ${args.join(" ")}`;
  const outputs: Record<string, CommandProbeResult> = {
    "node --version": { stdout: "v22.13.0", stderr: "", exitCode: 0 },
    "npm --version": { stdout: "11.6.2", stderr: "", exitCode: 0 },
    "pnpm --version": { stdout: "11.0.9", stderr: "", exitCode: 0 },
    "java -version": { stdout: "", stderr: "openjdk version \"17.0.12\" 2024-07-16", exitCode: 0 },
    "adb version": { stdout: "Android Debug Bridge version 1.0.41", stderr: "", exitCode: 0 }
  };
  return outputs[key];
}
