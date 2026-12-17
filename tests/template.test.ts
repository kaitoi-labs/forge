import { mkdtemp, readFile, readdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { capacitorVersion, forgeConfigSchema, nativePluginRegistry } from "@kaitoi/forge-shared";
import { createCapacitorProjectTemplate, renderCapacitorConfig } from "@kaitoi/forge-templates";

const majorOf = (range: string) => Number(range.replace(/^[^\d]*/, "").split(".")[0]);

describe("capacitor template", () => {
  it("renders the Capacitor config as JSON", () => {
    const config = forgeConfigSchema.parse({
      appId: "io.kaitoi.app",
      appName: "My App",
      capacitor: {
        backgroundColor: "#ffffff",
        allowNavigation: ["localhost"]
      }
    });

    const rendered = JSON.parse(renderCapacitorConfig(config));
    expect(rendered).toMatchObject({
      appId: "io.kaitoi.app",
      webDir: "www",
      backgroundColor: "#ffffff",
      server: { androidScheme: "https", cleartext: false, allowNavigation: ["localhost"] }
    });
    expect(rendered).not.toHaveProperty("bundledWebRuntime");
  });

  it("allows cleartext only when asked to, for live reload", () => {
    const config = forgeConfigSchema.parse({ appId: "io.kaitoi.app", appName: "My App" });
    expect(JSON.parse(renderCapacitorConfig(config, { cleartext: true })).server.cleartext).toBe(true);
  });

  // The Capacitor CLI can't read capacitor.config.ts unless TypeScript is installed, and
  // generated projects live outside any repo that would provide it.
  it("writes a JSON config and no TypeScript config", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "forge-template-"));
    const config = forgeConfigSchema.parse({ appId: "io.kaitoi.app", appName: "My App", plugins: { camera: true, biometrics: true } });

    await createCapacitorProjectTemplate({ config, targetDir: dir });

    const files = await readdir(dir);
    expect(files).toContain("capacitor.config.json");
    expect(files).not.toContain("capacitor.config.ts");

    const pkg = JSON.parse(await readFile(path.join(dir, "package.json"), "utf8"));
    expect(pkg.dependencies["@capacitor/camera"]).toBe("^8.2.8");
    expect(pkg.dependencies["@capgo/capacitor-native-biometric"]).toBe("^8.9.3");
    expect(Object.values(pkg.dependencies)).not.toContain("latest");
  });

  it("pins every plugin to the same major as Capacitor", () => {
    for (const plugin of nativePluginRegistry) {
      expect(plugin.version, plugin.packageName).not.toBe("latest");
      expect(majorOf(plugin.version), plugin.packageName).toBe(majorOf(capacitorVersion));
    }
  });
});
