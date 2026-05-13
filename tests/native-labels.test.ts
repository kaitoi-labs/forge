import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { forgeConfigSchema } from "@kaitoi/forge-shared";
import { applyNativeProjectSettings } from "@kaitoi/forge-core";

describe("native labels", () => {
  it("applies a short display name to iOS and Android labels", async () => {
    const dir = path.join(os.tmpdir(), `forge-labels-${Date.now()}`);
    await mkdir(dir, { recursive: true });
    const iosDir = path.join(dir, "ios", "App", "App");
    const androidDir = path.join(dir, "android", "app", "src", "main", "res", "values");
    await mkdir(iosDir, { recursive: true });
    await mkdir(androidDir, { recursive: true });
    await writeFile(path.join(iosDir, "Info.plist"), "<plist><dict><key>CFBundleDisplayName</key><string>Long Name</string></dict></plist>", "utf8");
    await writeFile(path.join(androidDir, "strings.xml"), '<resources><string name="app_name">Long Name</string><string name="title_activity_main">Long Name</string></resources>', "utf8");
    await writeFile(path.join(androidDir, "styles.xml"), '<resources><style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar"></style></resources>', "utf8");

    const config = forgeConfigSchema.parse({
      appId: "io.kaitoi.app",
      appName: "Long Name",
      appDisplayName: "Short",
      theme: "dark"
    });

    await applyNativeProjectSettings(config, dir);

    const plist = await readFile(path.join(iosDir, "Info.plist"), "utf8");
    expect(plist).toContain("<string>Short</string>");
    expect(plist).toContain("<key>UIUserInterfaceStyle</key>");
    expect(plist).toContain("<string>Dark</string>");
    expect(await readFile(path.join(androidDir, "strings.xml"), "utf8")).toContain('<string name="app_name">Short</string>');
    expect(await readFile(path.join(androidDir, "styles.xml"), "utf8")).toContain('parent="Theme.AppCompat.NoActionBar"');
  });
});
