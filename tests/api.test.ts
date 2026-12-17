import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { deriveAppId, resolveConfig } from "../packages/cli/src/api.js";
import { ForgeError } from "@kaitoi/forge-shared";

async function tempDir(): Promise<string> {
  return mkdtemp(path.join(os.tmpdir(), "forge-api-"));
}

describe("resolveConfig", () => {
  it("works from options alone, with ./dist as the default input", async () => {
    const dir = await tempDir();

    const config = await resolveConfig({ cwd: dir, appName: "Todo", appId: "com.example.todo", platforms: ["ios"] });

    expect(config).toMatchObject({ appName: "Todo", appId: "com.example.todo", platforms: ["ios"] });
    expect(config.input).toBe(path.join(dir, "dist"));
    expect(config.output).toBe(path.join(dir, "build"));
  });

  it("finds forge.config.mjs and puts options on top of it", async () => {
    const dir = await tempDir();
    await writeFile(path.join(dir, "forge.config.mjs"), 'export default { appId: "io.kaitoi.file", appName: "From File", input: "./www" };\n', "utf8");

    const config = await resolveConfig({ cwd: dir, appName: "From Option" });

    expect(config).toMatchObject({ appId: "io.kaitoi.file", appName: "From Option", input: path.join(dir, "www") });
  });

  it("accepts the config as an object", async () => {
    const dir = await tempDir();

    const config = await resolveConfig({ cwd: dir, config: { appId: "io.kaitoi.object", appName: "Object", theme: "dark" }, input: "site" });

    expect(config).toMatchObject({ appId: "io.kaitoi.object", theme: "dark", input: path.join(dir, "site") });
  });

  it("fails clearly when a named config file doesn't exist", async () => {
    const dir = await tempDir();

    const error = await resolveConfig({ cwd: dir, config: "nope.config.ts" }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ForgeError);
    expect(error).toMatchObject({ code: "CONFIG_NOT_FOUND" });
  });

  it("reports invalid settings with a code", async () => {
    const dir = await tempDir();

    await expect(resolveConfig({ cwd: dir, appId: "not valid" })).rejects.toMatchObject({ code: "CONFIG_INVALID" });
  });
});

describe("deriveAppId", () => {
  it("makes a valid bundle id from any app name", () => {
    expect(deriveAppId("My Todo App")).toBe("io.kaitoi.my.todo.app");
    expect(deriveAppId("2048 Game")).toBe("io.kaitoi.app2048.game");
    expect(deriveAppId("!!!")).toBe("io.kaitoi.app");
  });
});
