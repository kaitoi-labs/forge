import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { forgeConfigSchema } from "@kaitoi/forge-shared";
import { applyNativeProjectSettings } from "@kaitoi/forge-core";

// Trimmed from the Capacitor 8 Android template.
const capacitorStyles = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
    </style>

    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:background">@drawable/splash</item>
    </style>
</resources>
`;

async function nativeFixture() {
  const dir = path.join(os.tmpdir(), `forge-labels-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  const iosDir = path.join(dir, "ios", "App", "App");
  const androidDir = path.join(dir, "android", "app", "src", "main", "res", "values");
  await mkdir(path.join(iosDir, "Base.lproj"), { recursive: true });
  await mkdir(androidDir, { recursive: true });
  await writeFile(path.join(iosDir, "Info.plist"), "<plist><dict><key>CFBundleDisplayName</key><string>Long Name</string></dict></plist>", "utf8");
  await writeFile(path.join(iosDir, "Base.lproj", "LaunchScreen.storyboard"), '<imageView><color key="backgroundColor" systemColor="systemBackgroundColor"/></imageView>', "utf8");
  await writeFile(path.join(androidDir, "strings.xml"), '<resources><string name="app_name">Long Name</string><string name="title_activity_main">Long Name</string></resources>', "utf8");
  await writeFile(path.join(androidDir, "styles.xml"), capacitorStyles, "utf8");
  return { dir, iosDir, androidDir };
}

describe("native labels", () => {
  it("applies a short display name and theme to iOS and Android", async () => {
    const { dir, iosDir, androidDir } = await nativeFixture();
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
    const styles = await readFile(path.join(androidDir, "styles.xml"), "utf8");
    expect(styles).toContain('parent="Theme.AppCompat.NoActionBar"');
    expect(styles).toContain('Theme.AppCompat.NoActionBar">\n        <item name="android:forceDarkAllowed">false</item>\n        <item name="windowActionBar">');
  });

  it("sets the launch background on iOS and on Android's splash theme", async () => {
    const { dir, iosDir, androidDir } = await nativeFixture();
    const config = forgeConfigSchema.parse({ appId: "io.kaitoi.app", appName: "App" });

    await applyNativeProjectSettings(config, dir, { launchBackgroundColor: "#1d1d1f" });
    await applyNativeProjectSettings(config, dir, { launchBackgroundColor: "#1d1d1f" });

    expect(await readFile(path.join(iosDir, "Base.lproj", "LaunchScreen.storyboard"), "utf8")).toContain('red="0.113725" green="0.113725" blue="0.121569"');
    expect(await readFile(path.join(androidDir, "forge_colors.xml"), "utf8")).toContain('<color name="forge_splash_background">#1d1d1f</color>');
    const styles = await readFile(path.join(androidDir, "styles.xml"), "utf8");
    const launchStyle = styles.slice(styles.indexOf("AppTheme.NoActionBarLaunch"));
    expect(launchStyle.match(/windowSplashScreenBackground/g)).toHaveLength(1);
    expect(launchStyle).toContain('<item name="windowSplashScreenBackground">@color/forge_splash_background</item>');
    expect(launchStyle).toContain('<item name="android:background">@drawable/splash</item>');
  });

  it("puts plist keys in the top-level dictionary of Capacitor 8's nested Info.plist", async () => {
    const { dir, iosDir } = await nativeFixture();
    await writeFile(path.join(iosDir, "Info.plist"), capacitorInfoPlist, "utf8");
    const config = forgeConfigSchema.parse({ appId: "io.kaitoi.app", appName: "Snap", theme: "light", plugins: { camera: true, biometrics: true } });

    await applyNativeProjectSettings(config, dir);
    await applyNativeProjectSettings(config, dir);

    const plist = await readFile(path.join(iosDir, "Info.plist"), "utf8");
    const sceneManifest = plist.slice(plist.indexOf("<key>UIApplicationSceneManifest</key>"), plist.indexOf("<key>UIViewControllerBasedStatusBarAppearance</key>"));
    expect(sceneManifest).not.toContain("UIUserInterfaceStyle");
    expect(plist.match(/<key>UIUserInterfaceStyle<\/key>\s*<string>Light<\/string>/g)).toHaveLength(1);
    expect(plist.match(/<key>NSCameraUsageDescription<\/key>/g)).toHaveLength(1);
    expect(plist).toContain("<string>Snap uses Face ID to confirm it&apos;s you.</string>");
    expect(plist.trimEnd().endsWith("</dict>\n</plist>")).toBe(true);
  });

  it("keeps a usage description the project already has, and adds none for plugins that are off", async () => {
    const { dir, iosDir } = await nativeFixture();
    await writeFile(path.join(iosDir, "Info.plist"), capacitorInfoPlist.replace("</dict>\n</plist>", "\t<key>NSCameraUsageDescription</key>\n\t<string>Scan receipts.</string>\n</dict>\n</plist>"), "utf8");

    await applyNativeProjectSettings(forgeConfigSchema.parse({ appId: "io.kaitoi.app", appName: "Snap", plugins: { camera: true } }), dir);
    const withCamera = await readFile(path.join(iosDir, "Info.plist"), "utf8");
    expect(withCamera).toContain("<string>Scan receipts.</string>");
    expect(withCamera).not.toContain("uses the camera");
    expect(withCamera).not.toContain("NSFaceIDUsageDescription");
  });
});

// Trimmed from the Capacitor 8 iOS template: the scene manifest nests dictionaries.
const capacitorInfoPlist = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
	<key>CFBundleDisplayName</key>
	<string>App</string>
	<key>UIApplicationSceneManifest</key>
	<dict>
		<key>UISceneConfigurations</key>
		<dict>
			<key>UIWindowSceneSessionRoleApplication</key>
			<array>
				<dict>
					<key>UISceneConfigurationName</key>
					<string>Default Configuration</string>
				</dict>
			</array>
		</dict>
	</dict>
	<key>UIViewControllerBasedStatusBarAppearance</key>
	<true/>
</dict>
</plist>
`;
