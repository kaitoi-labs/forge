import path from "node:path";
import { pathExists, readTextFile, writeTextFile, type ForgeConfig, type PluginCapabilities } from "@kaitoi/forge-shared";

export interface NativeProjectSettingsOptions {
  /** Launch screen color. Defaults to config.capacitor.backgroundColor. */
  launchBackgroundColor?: string;
}

export async function applyNativeProjectSettings(config: ForgeConfig, projectDir: string, options: NativeProjectSettingsOptions = {}): Promise<void> {
  await applyNativeLabels(config, projectDir);
  await applyNativeTheme(config, projectDir);
  await applyIosUsageDescriptions(config, projectDir);
  const launchBackgroundColor = options.launchBackgroundColor ?? config.capacitor.backgroundColor;
  if (launchBackgroundColor) {
    await applyNativeLaunchBackground(launchBackgroundColor, projectDir);
  }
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

export async function applyNativeLaunchBackground(backgroundColor: string, projectDir: string): Promise<void> {
  await Promise.all([
    applyIosLaunchBackground(projectDir, backgroundColor),
    applyAndroidLaunchBackground(projectDir, backgroundColor)
  ]);
}

async function applyIosDisplayName(projectDir: string, displayName: string): Promise<void> {
  const plistPath = path.join(projectDir, "ios", "App", "App", "Info.plist");
  if (!(await pathExists(plistPath))) return;

  await writeTextFile(plistPath, setPlistString(await readTextFile(plistPath), "CFBundleDisplayName", displayName));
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
  const next = theme === "system"
    ? removePlistKey(plist, "UIUserInterfaceStyle")
    : setPlistString(plist, "UIUserInterfaceStyle", theme === "light" ? "Light" : "Dark");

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
  const updated = setStyleItem(
    styles.replace(/<style name="AppTheme\.NoActionBar" parent="[^"]+">/, `<style name="AppTheme.NoActionBar" parent="${parent}">`),
    "AppTheme.NoActionBar",
    "android:forceDarkAllowed",
    theme === "system" ? "true" : "false"
  );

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

// Capacitor's launch theme extends Theme.SplashScreen, so on Android 12+ the system splash
// paints windowSplashScreenBackground. Forge keeps its color in its own resource file.
async function applyAndroidLaunchBackground(projectDir: string, backgroundColor: string): Promise<void> {
  const valuesDir = path.join(projectDir, "android", "app", "src", "main", "res", "values");
  const stylesPath = path.join(valuesDir, "styles.xml");
  if (!(await pathExists(stylesPath))) return;

  await writeTextFile(path.join(valuesDir, "forge_colors.xml"), `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="forge_splash_background">${backgroundColor}</color>
</resources>
`);

  const styles = await readTextFile(stylesPath);
  await writeTextFile(stylesPath, setStyleItem(styles, "AppTheme.NoActionBarLaunch", "windowSplashScreenBackground", "@color/forge_splash_background"));
}

/** Sets <item name="..."> inside the named <style>, replacing an existing one. */
function setStyleItem(styles: string, styleName: string, itemName: string, value: string): string {
  const stylePattern = new RegExp(`(<style name="${escapeRegExp(styleName)}"[^>]*>)([\\s\\S]*?)(\\s*</style>)`);
  return styles.replace(stylePattern, (_match, open: string, body: string, close: string) => {
    const itemPattern = new RegExp(`\\s*<item name="${escapeRegExp(itemName)}">[\\s\\S]*?</item>`, "g");
    const withoutItem = body.replace(itemPattern, "");
    return `${open}\n        <item name="${itemName}">${value}</item>${withoutItem}${close}`;
  });
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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

// iOS ends an app that uses one of these features without a reason in Info.plist, so plugins
// that need them get a default. Store submissions may want more specific wording.
const iosUsageDescriptions: Partial<Record<keyof PluginCapabilities, (appName: string) => Record<string, string>>> = {
  camera: (appName) => ({
    NSCameraUsageDescription: `${appName} uses the camera to take photos.`,
    NSPhotoLibraryUsageDescription: `${appName} uses your photo library so you can choose photos.`,
    NSPhotoLibraryAddUsageDescription: `${appName} saves photos to your photo library.`
  }),
  biometrics: (appName) => ({
    NSFaceIDUsageDescription: `${appName} uses Face ID to confirm it's you.`
  })
};

/** Adds the usage descriptions enabled plugins need, keeping any the project already has. */
export async function applyIosUsageDescriptions(config: ForgeConfig, projectDir: string): Promise<void> {
  const plistPath = path.join(projectDir, "ios", "App", "App", "Info.plist");
  if (!(await pathExists(plistPath))) return;

  const appName = config.appDisplayName ?? config.appName;
  let plist = await readTextFile(plistPath);
  for (const [capability, describe] of Object.entries(iosUsageDescriptions)) {
    if (!config.plugins[capability as keyof PluginCapabilities] || !describe) continue;
    for (const [key, value] of Object.entries(describe(appName))) {
      if (!plist.includes(`<key>${key}</key>`)) plist = setPlistString(plist, key, value);
    }
  }
  await writeTextFile(plistPath, plist);
}

/**
 * Sets a string in the plist's top-level dictionary. Capacitor 8's Info.plist nests
 * dictionaries (UIApplicationSceneManifest), so new keys go before the last </dict>, not the first.
 */
export function setPlistString(plist: string, key: string, value: string): string {
  const entry = new RegExp(`(<key>${key}</key>\\s*)<string>[\\s\\S]*?</string>`);
  const escaped = escapeXml(value);
  if (entry.test(plist)) return plist.replace(entry, (_match, prefix: string) => `${prefix}<string>${escaped}</string>`);
  const end = plist.lastIndexOf("</dict>");
  if (end === -1) return plist;
  return `${plist.slice(0, end)}\t<key>${key}</key>\n\t<string>${escaped}</string>\n${plist.slice(end)}`;
}

function removePlistKey(plist: string, key: string): string {
  return plist.replace(new RegExp(`\\s*<key>${key}</key>\\s*<string>[\\s\\S]*?</string>`), "");
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
