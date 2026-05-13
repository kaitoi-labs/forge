import { mkdtemp, mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runDoctor } from "@kaitoi/forge-core";
import type { CommandProbeResult } from "@kaitoi/forge-shared";

describe("doctor", () => {
  it("reads versions from stdout and stderr", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "forge-doctor-"));
    const sdk = path.join(dir, "android-sdk");
    await mkdir(sdk, { recursive: true });

    const checks = await runDoctor({
      cwd: dir,
      env: { ANDROID_HOME: sdk },
      platform: "linux",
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
});

function commandOutput(command: string, args: string[]): CommandProbeResult | undefined {
  const key = `${command} ${args.join(" ")}`;
  const outputs: Record<string, CommandProbeResult> = {
    "node --version": { stdout: "v22.13.0", stderr: "", exitCode: 0 },
    "pnpm --version": { stdout: "11.0.9", stderr: "", exitCode: 0 },
    "java -version": { stdout: "", stderr: "openjdk version \"17.0.12\" 2024-07-16", exitCode: 0 },
    "adb version": { stdout: "Android Debug Bridge version 1.0.41", stderr: "", exitCode: 0 },
    "pnpm exec cap --version": { stdout: "8.3.3", stderr: "", exitCode: 0 }
  };
  return outputs[key];
}
