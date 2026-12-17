import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { forgeConfigSchema } from "@kaitoi/forge-shared";
import { loadConfig, mergeConfig } from "@kaitoi/forge-core";

describe("config schema", () => {
  it("applies sensible defaults", () => {
    const config = forgeConfigSchema.parse({
      appId: "io.kaitoi.app",
      appName: "My App"
    });

    expect(config.input).toBe("./dist");
    expect(config.output).toBe("./build");
    expect(config.platforms).toEqual(["ios", "android"]);
    expect(config.theme).toBe("system");
    // Left unset so Forge can tell a chosen color from a default one.
    expect(config.capacitor.backgroundColor).toBeUndefined();
    expect(config.capacitor.allowNavigation).toEqual([]);
  });

  it("validates native bundle ids", () => {
    expect(() => forgeConfigSchema.parse({
      appId: "not valid",
      appName: "Bad App"
    })).toThrow();
  });

  it("merges nested overrides without losing defaults", () => {
    const merged = mergeConfig({
      appId: "io.kaitoi.app",
      appName: "My App",
      assets: { icon: "./icon.png" },
      capacitor: { backgroundColor: "#000000" }
    }, {
      output: "./out",
      assets: { splash: "./splash.png" },
      capacitor: { allowNavigation: ["localhost"] }
    });

    expect(merged.assets).toEqual({ icon: "./icon.png", splash: "./splash.png" });
    expect(merged.capacitor).toEqual({ backgroundColor: "#000000", allowNavigation: ["localhost"] });
    expect(merged.output).toBe("./out");
  });

  it("does not erase nested config values with undefined overrides", () => {
    const merged = mergeConfig({
      appId: "io.kaitoi.app",
      appName: "My App",
      assets: { icon: "./icon.png", splash: "./splash.png" }
    }, {
      assets: { icon: undefined }
    });

    expect(merged.assets).toEqual({ icon: "./icon.png", splash: "./splash.png" });
  });
});

describe("loading forge.config.ts", () => {
  // `forge init` writes this import. It has to load where kaitoi-forge isn't installed.
  it("resolves the kaitoi-forge import outside any project that installs it", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "forge-config-"));
    await writeFile(path.join(dir, "forge.config.ts"), `import { defineConfig } from "kaitoi-forge";

export default defineConfig({ appId: "io.kaitoi.outside", appName: "Outside", theme: "dark" });
`, "utf8");

    const config = await loadConfig({ cwd: dir });

    expect(config.appId).toBe("io.kaitoi.outside");
    expect(config.theme).toBe("dark");
    expect(config.input).toBe(path.join(dir, "dist"));
  });

  it("says why a config failed to load", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "forge-config-"));
    await writeFile(path.join(dir, "forge.config.ts"), "import x from \"./missing-module\";\nexport default x;\n", "utf8");

    await expect(loadConfig({ cwd: dir })).rejects.toThrow(/missing-module/);
  });
});
