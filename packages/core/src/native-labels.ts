import path from "node:path";
import { pathExists, readTextFile, writeTextFile, type ForgeConfig } from "@kaitoi/forge-shared";

export async function applyNativeProjectSettings(config: ForgeConfig, projectDir: string): Promise<void> {
  await applyNativeLabels(config, projectDir);
  await applyNativeTheme(config, projectDir);
  await applyNativeLaunchBackground(config, projectDir);
}

export async function applyNativeLabels(config: ForgeConfig, projectDir: string): Promise<void> {
  const displayName = config.appDisplayName ?? config.appName;
  await Promise.all([
    applyIosDisplayName(projectDir, displayName),
    applyAndroidDisplayName(projectDir, displayName)
  ]);
}

export async function applyNativeTheme(config: ForgeConfig, projectDir: string): Promise<void> {
  await Promise.all([
    applyIosTheme(projectDir, config.theme),
    applyAndroidTheme(projectDir, config.theme)
  ]);
}

export async function applyNativeLaunchBackground(config: ForgeConfig, projectDir: string): Promise<void> {
  await Promise.all([
    applyIosLaunchBackground(projectDir, config.capacitor.backgroundColor),
    applyAndroidLaunchBackground(projectDir, config.capacitor.backgroundColor)
  ]);
}

async function applyIosDisplayName(projectDir: string, displayName: string): Promise<void> {
  const plistPath = path.join(projectDir, "ios", "App", "App", "Info.plist");
  if (!(await pathExists(plistPath))) return;

  const escaped = escapeXml(displayName);
  const plist = await readTextFile(plistPath);
  const updated = plist.includes("<key>CFBundleDisplayName</key>")
    ? plist.replace(/<key>CFBundleDisplayName<\/key>\s*<string>[\s\S]*?<\/string>/, `<key>CFBundleDisplayName</key>\n        <string>${escaped}</string>`)
    : plist.replace("</dict>", `\t<key>CFBundleDisplayName</key>\n\t<string>${escaped}</string>\n</dict>`);

  await writeTextFile(plistPath, updated);
}

async function applyAndroidDisplayName(projectDir: string, displayName: string): Promise<void> {
  const stringsPath = path.join(projectDir, "android", "app", "src", "main", "res", "values", "strings.xml");
  if (!(await pathExists(stringsPath))) return;

  const escaped = escapeXml(displayName);
  const strings = await readTextFile(stringsPath);
  const updated = strings
    .replace(/<string name="app_name">[\s\S]*?<\/string>/, `<string name="app_name">${escaped}</string>`)
    .replace(/<string name="title_activity_main">[\s\S]*?<\/string>/, `<string name="title_activity_main">${escaped}</string>`);

  await writeTextFile(stringsPath, updated);
}

async function applyIosTheme(projectDir: string, theme: ForgeConfig["theme"]): Promise<void> {
  const plistPath = path.join(projectDir, "ios", "App", "App", "Info.plist");
  if (!(await pathExists(plistPath))) return;

  const plist = await readTextFile(plistPath);
  const withoutExisting = plist.replace(/\s*<key>UIUserInterfaceStyle<\/key>\s*<string>[\s\S]*?<\/string>/, "");
  const next = theme === "system"
    ? withoutExisting
    : withoutExisting.replace("</dict>", `\t<key>UIUserInterfaceStyle</key>\n\t<string>${theme === "light" ? "Light" : "Dark"}</string>\n</dict>`);

  await writeTextFile(plistPath, next);
}

async function applyAndroidTheme(projectDir: string, theme: ForgeConfig["theme"]): Promise<void> {
  const stylesPath = path.join(projectDir, "android", "app", "src", "main", "res", "values", "styles.xml");
  if (!(await pathExists(stylesPath))) return;

  const parent = theme === "system"
    ? "Theme.AppCompat.DayNight.NoActionBar"
    : theme === "light"
      ? "Theme.AppCompat.Light.NoActionBar"
      : "Theme.AppCompat.NoActionBar";

  const styles = await readTextFile(stylesPath);
  const updated = styles
    .replace(/<style name="AppTheme\.NoActionBar" parent="[^"]+">/, `<style name="AppTheme.NoActionBar" parent="${parent}">`)
    .replace(/<item name="android:forceDarkAllowed">[\s\S]*?<\/item>\s*/g, "")
    .replace(/(<style name="AppTheme\.NoActionBar" parent="[^"]+">\s*)/, `$1\n        <item name="android:forceDarkAllowed">${theme === "system" ? "true" : "false"}</item>`);

  await writeTextFile(stylesPath, updated);
}

async function applyIosLaunchBackground(projectDir: string, backgroundColor: string): Promise<void> {
  const storyboardPath = path.join(projectDir, "ios", "App", "App", "Base.lproj", "LaunchScreen.storyboard");
  if (!(await pathExists(storyboardPath))) return;

  const color = hexToRgbUnit(backgroundColor);
  const storyboard = await readTextFile(storyboardPath);
  const fixedColor = `<color key="backgroundColor" red="${color.r}" green="${color.g}" blue="${color.b}" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>`;
  const updated = storyboard.replace(/<color key="backgroundColor"[\s\S]*?\/>/, fixedColor);

  await writeTextFile(storyboardPath, updated);
}

async function applyAndroidLaunchBackground(projectDir: string, backgroundColor: string): Promise<void> {
  const colorsPath = path.join(projectDir, "android", "app", "src", "main", "res", "values", "colors.xml");
  if (!(await pathExists(colorsPath))) return;

  const colors = await readTextFile(colorsPath);
  const updated = colors.includes('name="forge_splash_background"')
    ? colors.replace(/<color name="forge_splash_background">[\s\S]*?<\/color>/, `<color name="forge_splash_background">${backgroundColor}</color>`)
    : colors.replace("</resources>", `    <color name="forge_splash_background">${backgroundColor}</color>\n</resources>`);

  await writeTextFile(colorsPath, updated);
}

function hexToRgbUnit(hex: string): { r: string; g: string; b: string } {
  const normalized = hex.replace("#", "");
  const channel = (offset: number) => (Number.parseInt(normalized.slice(offset, offset + 2), 16) / 255).toFixed(6);
  return {
    r: channel(0),
    g: channel(2),
    b: channel(4)
  };
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
