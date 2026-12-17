import { describe, expect, it } from "vitest";
import { detectPackageManager, ForgeError, installCommand, probe, run, runBuffer, summarizeFailure } from "@kaitoi/forge-shared";

describe("command failures", () => {
  // The Capacitor CLI prints its errors on stdout, e.g. the missing-TypeScript error.
  it("reports output a failing command printed on stdout", async () => {
    const error = await run(process.execPath, ["-e", "console.log('[error] Could not find installation of TypeScript.'); process.exit(1)"]).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ForgeError);
    expect((error as ForgeError).suggestion).toContain("Could not find installation of TypeScript.");
  });

  it("keeps the last lines of long output", () => {
    const summary = summarizeFailure({ all: Array.from({ length: 50 }, (_, index) => `line ${index + 1}`).join("\n") });

    expect(summary).toContain("last 20 of 50 lines");
    expect(summary).toContain("line 50");
    expect(summary).not.toContain("line 30\n");
  });

  it("falls back to the short message when there is no output", () => {
    expect(summarizeFailure({ all: "", shortMessage: "Command failed with exit code 1" })).toBe("Command failed with exit code 1");
  });
});

describe("command timeouts and binary output", () => {
  it("names a timeout as a timeout", async () => {
    const error = await run(process.execPath, ["-e", "setTimeout(() => {}, 10000)"], { timeout: 200 }).catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code: "COMMAND_TIMED_OUT" });
    expect((error as ForgeError).message).toMatch(/^Command timed out after 0s/);
  });

  it("returns raw bytes", async () => {
    const bytes = await runBuffer(process.execPath, ["-e", "process.stdout.write(Buffer.from([0, 255, 137, 80]))"]);

    expect([...bytes]).toEqual([0, 255, 137, 80]);
  });
});

describe("package manager", () => {
  it("uses the one that launched Forge, an explicit choice, or npm", () => {
    expect(detectPackageManager({})).toBe("npm");
    expect(detectPackageManager({ npm_config_user_agent: "npm/11.0.0 node/v24.0.0 darwin arm64" })).toBe("npm");
    expect(detectPackageManager({ npm_config_user_agent: "pnpm/11.0.9 npm/? node/v24.0.0 darwin arm64" })).toBe("pnpm");
    expect(detectPackageManager({ npm_config_user_agent: "yarn/4.5.0 npm/? node/v24.0.0" })).toBe("npm");
    expect(detectPackageManager({ FORGE_PACKAGE_MANAGER: "PNPM", npm_config_user_agent: "npm/11.0.0" })).toBe("pnpm");
  });

  it("installs without audits or prompts", () => {
    expect(installCommand("npm")).toEqual({ command: "npm", args: ["install", "--no-audit", "--no-fund", "--loglevel=error"] });
    expect(installCommand("pnpm").args).toContain("--frozen-lockfile=false");
  });
});

describe("probe", () => {
  // Missing tools used to come back with exit code 0, so doctor reported them as installed.
  it("reports a command that isn't installed as missing", async () => {
    expect(await probe("forge-test-no-such-command", ["--version"])).toBeUndefined();
  });

  it("still reports a command that ran and failed", async () => {
    expect(await probe(process.execPath, ["-e", "process.exit(3)"])).toMatchObject({ exitCode: 3 });
  });
});
