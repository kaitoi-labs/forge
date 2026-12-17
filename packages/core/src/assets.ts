import path from "node:path";
import sharp from "sharp";
import { copyDir, ensureDir, pathExists, run, writeTextFile, type ForgeConfig } from "@kaitoi/forge-shared";

const splashSize = 2732;
const iconSize = 620;

export async function prepareAssets(config: ForgeConfig, projectDir: string): Promise<void> {
  const assetsDir = path.join(projectDir, "assets");
  await ensureDir(assetsDir);

  let copiedIcon: string | undefined;
  if (config.assets.icon && await pathExists(config.assets.icon)) {
    copiedIcon = path.join(assetsDir, "icon" + path.extname(config.assets.icon));
    await copyDir(config.assets.icon, copiedIcon);
  }
  if (config.assets.splash && await pathExists(config.assets.splash)) {
    await copyDir(config.assets.splash, path.join(assetsDir, "splash" + path.extname(config.assets.splash)));
  } else if (copiedIcon) {
    await generateSplashFromIcon({
      icon: copiedIcon,
      output: path.join(assetsDir, "splash.png"),
      appName: config.appName,
      fallbackColor: config.capacitor.backgroundColor ?? "#000000"
    });
  }
  if (config.assets.splashDark && await pathExists(config.assets.splashDark)) {
    await copyDir(config.assets.splashDark, path.join(assetsDir, "splash-dark" + path.extname(config.assets.splashDark)));
  }

  await writeTextFile(path.join(assetsDir, "README.md"), "Forge places icon and splash sources here before running @capacitor/assets.\n");
}

export async function generateNativeAssets(projectDir: string): Promise<void> {
  await run("capacitor-assets", ["generate"], { cwd: projectDir });
}

export async function generateSplashFromIcon(options: { icon: string; output: string; appName: string; fallbackColor: string }): Promise<void> {
  const background = (await inferIconBackground(options.icon)) ?? options.fallbackColor;
  const iconPng = await sharp(options.icon)
    .resize(iconSize, iconSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  const svg = `<svg width="${splashSize}" height="${splashSize}" viewBox="0 0 ${splashSize} ${splashSize}" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" fill="${background}"/>
  <image href="data:image/png;base64,${iconPng.toString("base64")}" x="${(splashSize - iconSize) / 2}" y="880" width="${iconSize}" height="${iconSize}" preserveAspectRatio="xMidYMid meet"/>
  <text x="50%" y="1655" text-anchor="middle" font-family="Avenir Next, Avenir, -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', Arial, sans-serif" font-size="104" font-weight="600" fill="${readableTextColor(background)}">${escapeXml(options.appName)}</text>
</svg>`;

  await sharp(Buffer.from(svg)).png().toFile(options.output);
}

/** Average color of the icon's opaque edge pixels, or the fallback when it can't tell. */
export async function inferIconBackground(icon: string, fallbackColor?: string): Promise<string | undefined> {
  try {
    const image = sharp(icon).resize(96, 96, { fit: "cover" }).ensureAlpha();
    const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
    const samples: Array<{ r: number; g: number; b: number; a: number }> = [];
    const edge = 10;

    for (let y = 0; y < info.height; y += 1) {
      for (let x = 0; x < info.width; x += 1) {
        const isEdge = x < edge || y < edge || x >= info.width - edge || y >= info.height - edge;
        if (!isEdge) continue;
        const index = (y * info.width + x) * info.channels;
        const a = data[index + 3] ?? 255;
        if (a < 32) continue;
        samples.push({
          r: data[index] ?? 0,
          g: data[index + 1] ?? 0,
          b: data[index + 2] ?? 0,
          a
        });
      }
    }

    if (samples.length === 0) return fallbackColor;
    const average = samples.reduce((acc, sample) => ({
      r: acc.r + sample.r,
      g: acc.g + sample.g,
      b: acc.b + sample.b,
      a: acc.a + sample.a
    }), { r: 0, g: 0, b: 0, a: 0 });

    return rgbToHex({
      r: Math.round(average.r / samples.length),
      g: Math.round(average.g / samples.length),
      b: Math.round(average.b / samples.length)
    });
  } catch {
    return fallbackColor;
  }
}

function readableTextColor(background: string): string {
  const { r, g, b } = hexToRgb(background);
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance > 0.62 ? "#111827" : "#ffffff";
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const normalized = hex.replace("#", "");
  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16)
  };
}

function rgbToHex(color: { r: number; g: number; b: number }): string {
  return `#${toHex(color.r)}${toHex(color.g)}${toHex(color.b)}`;
}

function toHex(value: number): string {
  return Math.max(0, Math.min(255, value)).toString(16).padStart(2, "0");
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
