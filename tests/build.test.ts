import { mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { buildApp, createConfig, resolveRuntimeConfig } from "@kaitoi/forge-core";
import type { ForgeConfigInput } from "@kaitoi/forge-shared";

// dryRun skips installing Capacitor and the native steps; everything Forge generates still runs.
const context = (cwd: string) => ({ cwd, dryRun: true });

async function project(html: string, extra: Partial<ForgeConfigInput> = {}) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "forge-build-"));
  await writeFile(path.join(dir, "index.html"), html, "utf8");
  const config = createConfig({ appId: "io.kaitoi.build", appName: "Build", input: "index.html", platforms: ["ios"], ...extra }, dir);
  return { dir, config };
}

async function solidIcon(file: string, color: string): Promise<void> {
  await sharp({ create: { width: 64, height: 64, channels: 4, background: color } }).png().toFile(file);
}

describe("build cache", () => {
  it("keeps only the most recent cache entries", async () => {
    const { dir, config } = await project("<html><body>0</body></html>");
    const projects: string[] = [];
    for (let version = 0; version < 5; version += 1) {
      await writeFile(path.join(dir, "index.html"), `<html><body>${version}</body></html>`, "utf8");
      projects.push((await buildApp(config, context(dir), { skipNativeBuild: true })).projectDir);
    }

    const entries = await readdir(path.join(dir, "build", ".forge-cache"));
    expect(new Set(projects).size).toBe(5);
    expect(entries).toHaveLength(3);
    expect(entries).toContain(path.basename(path.dirname(projects[4] ?? "")));
  });

  it("rebuilds when the icon's contents change at the same path", async () => {
    const { dir, config } = await project("<html><body></body></html>", { assets: { icon: "icon.png" } });
    await solidIcon(path.join(dir, "icon.png"), "#ff0000");
    const first = await buildApp(config, context(dir), { skipNativeBuild: true });
    await solidIcon(path.join(dir, "icon.png"), "#0000ff");
    const second = await buildApp(config, context(dir), { skipNativeBuild: true });

    expect(second.projectDir).not.toBe(first.projectDir);
    expect(second.cacheHit).toBe(false);
  });

  it("rebuilds when a referenced local file changes, and reports missing ones", async () => {
    const { dir, config } = await project('<html><body><script src="app.js"></script><script src="gone.js"></script></body></html>');
    await writeFile(path.join(dir, "app.js"), "console.log(1)", "utf8");
    const first = await buildApp(config, context(dir), { skipNativeBuild: true });
    const again = await buildApp(config, context(dir), { skipNativeBuild: true });
    await writeFile(path.join(dir, "app.js"), "console.log(2)", "utf8");
    const changed = await buildApp(config, context(dir), { skipNativeBuild: true });

    expect(again.cacheHit).toBe(true);
    expect(again.projectDir).toBe(first.projectDir);
    expect(changed.projectDir).not.toBe(first.projectDir);
    expect(first.warnings).toEqual([expect.stringContaining("references gone.js")]);
    expect(await readFile(path.join(changed.projectDir, "www", "app.js"), "utf8")).toBe("console.log(2)");
  });

  it("shares one cached project between platforms", async () => {
    const { dir, config } = await project("<html><body></body></html>");

    const ios = await buildApp({ ...config, platforms: ["ios"] }, context(dir), { skipNativeBuild: true });
    const android = await buildApp({ ...config, platforms: ["android"] }, context(dir), { skipNativeBuild: true });

    expect(android.projectDir).toBe(ios.projectDir);
    expect(android.cacheHit).toBe(true);
  });

  it("records the JSON Capacitor config as build metadata", async () => {
    const { dir, config } = await project("<html><body></body></html>");
    await buildApp(config, context(dir), { skipNativeBuild: true });

    const metadata = await readdir(path.join(dir, "build", "metadata"));
    expect(metadata).toContain("capacitor.config.json");
    expect(metadata).not.toContain("capacitor.config.ts");
  });
});

describe("background colors", () => {
  it("uses the icon's background for the launch screen and leaves the page's alone", async () => {
    const { dir, config } = await project("<html><head><style>body{background:#1d1d1f}</style></head><body></body></html>", { assets: { icon: "icon.png" } });
    await solidIcon(path.join(dir, "icon.png"), "#ffffff");

    const runtime = await resolveRuntimeConfig(config);
    expect(runtime.config.capacitor.backgroundColor).toBe("#ffffff");
    expect(runtime.explicitBackgroundColor).toBeUndefined();

    const result = await buildApp(config, context(dir), { skipNativeBuild: true });
    const html = await readFile(path.join(result.projectDir, "www", "index.html"), "utf8");
    expect(html).not.toContain("html { background");
  });

  it("falls back to the page's background when there's no icon", async () => {
    const { config } = await project("<html><head><style>html,body{margin:0}body{background:#1d1d1f}</style></head><body></body></html>");
    expect((await resolveRuntimeConfig(config)).config.capacitor.backgroundColor).toBe("#1d1d1f");
  });

  it("uses a configured color everywhere", async () => {
    const { config } = await project("<html><body></body></html>", { capacitor: { backgroundColor: "#123456" } });
    const runtime = await resolveRuntimeConfig(config);
    expect(runtime.config.capacitor.backgroundColor).toBe("#123456");
    expect(runtime.explicitBackgroundColor).toBe("#123456");
  });
});
