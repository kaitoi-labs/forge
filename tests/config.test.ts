import { describe, expect, it } from "vitest";
import { forgeConfigSchema } from "@kaitoi/forge-shared";
import { mergeConfig } from "@kaitoi/forge-core";

describe("config schema", () => {
  it("applies sensible defaults", () => {
    const config = forgeConfigSchema.parse({
      appId: "io.kaitoi.app",
      appName: "My App"
    });

    expect(config.input).toBe("./dist/index.html");
    expect(config.output).toBe("./build");
    expect(config.platforms).toEqual(["ios", "android"]);
    expect(config.theme).toBe("system");
    expect(config.capacitor.backgroundColor).toBe("#000000");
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
