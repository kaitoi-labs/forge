import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import emojiRegex from "emoji-regex";
import { copyDir, ensureDir, isDirectory, pathExists, readTextFile, writeTextFile } from "@kaitoi/forge-shared";

const require = createRequire(import.meta.url);
const emojiDataPackageDir = path.dirname(require.resolve("emoji-datasource-twitter/package.json"));
const emojiPngCache = new Map<string, string | undefined>();

export interface PackageHtmlOptions {
  input: string;
  webDir: string;
  startupSplash?: string;
  backgroundColor?: string;
}

export async function packageHtmlApp(options: PackageHtmlOptions): Promise<void> {
  await ensureDir(options.webDir);
  const startupSplashUrl = await copyStartupSplash(options);

  if (await isDirectory(options.input)) {
    await copyDir(options.input, options.webDir);
    const indexPath = path.join(options.webDir, "index.html");
    if (await pathExists(indexPath)) {
      const html = await readTextFile(indexPath);
      const rewritten = await inlineEmojiImages(rewriteHtmlForCapacitor(html, { backgroundColor: options.backgroundColor, startupSplashUrl }));
      await writeTextFile(indexPath, rewritten);
    }
    return;
  }

  const html = await readTextFile(options.input);
  const rewritten = await inlineEmojiImages(rewriteHtmlForCapacitor(html, { backgroundColor: options.backgroundColor, startupSplashUrl }));
  await writeTextFile(path.join(options.webDir, "index.html"), rewritten);
}

export function rewriteHtmlForCapacitor(html: string, options: { backgroundColor?: string; startupSplashUrl?: string } = {}): string {
  const backgroundColor = options.backgroundColor ?? inferInitialBackgroundColor(html) ?? "#000000";
  const bodyPadding = inferBodyPadding(html);
  const startupSplashImage = options.startupSplashUrl
    ? `\n        background-image: url("${options.startupSplashUrl}");`
    : "";
  const hasViewport = /<meta\s+name=["']viewport["']/i.test(html);
  const viewport = '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">';
  const safeHtml = hasViewport
    ? html.replace(/<meta\s+name=["']viewport["']\s+content=["']([^"']*)["']\s*\/?>/i, (_match, content: string) => {
      const nextContent = content.includes("viewport-fit=") ? content : `${content}, viewport-fit=cover`;
      return `<meta name="viewport" content="${nextContent}">`;
    })
    : html.replace(/<head([^>]*)>/i, `<head$1>\n    ${viewport}`);

  const forgeShell = `
    <meta name="forge-packaged" content="local-capacitor-bundle">
    <meta name="theme-color" content="${backgroundColor}">
    <style id="forge-mobile-shell">
      html {
        min-height: 100%;
        background: ${backgroundColor};
      }

      body {
        min-height: 100vh;
        min-height: 100dvh;
        padding-top: calc(${bodyPadding.top} + env(safe-area-inset-top)) !important;
        padding-right: calc(${bodyPadding.right} + env(safe-area-inset-right)) !important;
        padding-bottom: calc(${bodyPadding.bottom} + env(safe-area-inset-bottom)) !important;
        padding-left: calc(${bodyPadding.left} + env(safe-area-inset-left)) !important;
      }

      body, button, input, select, textarea {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", sans-serif;
      }

      .icon,
      .lock-indicator,
      .lock-indicator-left,
      [class*="emoji"],
      [data-emoji],
      [aria-label*="emoji"] {
        font-family: "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif !important;
      }

      .forge-emoji {
        display: inline;
        width: 1em;
        height: 1em;
        vertical-align: -0.12em;
      }

      img.forge-emoji {
        display: inline-block;
        width: 1em;
        height: 1em;
        vertical-align: -0.12em;
      }

      #forge-startup-splash {
        position: fixed;
        inset: 0;
        z-index: 2147483647;
        background-color: ${backgroundColor};
        ${startupSplashImage}
        background-size: cover;
        background-position: center;
        background-repeat: no-repeat;
        pointer-events: none;
        animation: forge-startup-splash-hide 1600ms ease 900ms forwards;
      }

      @keyframes forge-startup-splash-hide {
        to {
          opacity: 0;
          visibility: hidden;
        }
      }
    </style>
`;

  const withShell = safeHtml.includes("</head>")
    ? safeHtml.replace("</head>", `${forgeShell}</head>`)
    : `${forgeShell}${safeHtml}`;

  return options.startupSplashUrl ? injectStartupSplash(withShell) : withShell;
}

export function inferInitialBackgroundColor(html: string): string | undefined {
  const bodyRule = html.match(/body\s*\{(?<body>[\s\S]*?)\}/i)?.groups?.body;
  const background = bodyRule?.match(/background(?:-color)?\s*:\s*(?<value>[^;]+);/i)?.groups?.value;
  return background?.match(/#[0-9A-Fa-f]{6}/)?.[0];
}

function inferBodyPadding(html: string): { top: string; right: string; bottom: string; left: string } {
  const bodyRule = html.match(/body\s*\{(?<body>[\s\S]*?)\}/i)?.groups?.body;
  const padding = bodyRule?.match(/padding\s*:\s*(?<value>[^;]+);/i)?.groups?.value?.trim();
  if (!padding) {
    return { top: "0px", right: "0px", bottom: "0px", left: "0px" };
  }

  const parts = padding.split(/\s+/);
  if (parts.length === 1) {
    return { top: parts[0] ?? "0px", right: parts[0] ?? "0px", bottom: parts[0] ?? "0px", left: parts[0] ?? "0px" };
  }
  if (parts.length === 2) {
    return { top: parts[0] ?? "0px", right: parts[1] ?? "0px", bottom: parts[0] ?? "0px", left: parts[1] ?? "0px" };
  }
  if (parts.length === 3) {
    return { top: parts[0] ?? "0px", right: parts[1] ?? "0px", bottom: parts[2] ?? "0px", left: parts[1] ?? "0px" };
  }
  return { top: parts[0] ?? "0px", right: parts[1] ?? "0px", bottom: parts[2] ?? "0px", left: parts[3] ?? "0px" };
}

async function copyStartupSplash(options: PackageHtmlOptions): Promise<string | undefined> {
  if (!options.startupSplash || !(await pathExists(options.startupSplash))) {
    return undefined;
  }

  const splashFileName = "forge-splash.png";
  await copyDir(options.startupSplash, path.join(options.webDir, splashFileName));
  return splashFileName;
}

function injectStartupSplash(html: string): string {
  const splash = `<div id="forge-startup-splash" aria-hidden="true"></div>`;
  return html.includes("<body")
    ? html.replace(/<body([^>]*)>/i, `<body$1>${splash}`)
    : `${splash}${html}`;
}

export async function inlineEmojiImages(html: string): Promise<string> {
  const protectedBlocks: string[] = [];
  const protectedHtml = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, (block) => {
    const token = `%%FORGE_PROTECTED_BLOCK_${protectedBlocks.length}%%`;
    protectedBlocks.push(block);
    return token;
  });

  let replaced = "";
  let cursor = 0;
  const textNodeRegex = />([^<]+)</g;
  for (const match of protectedHtml.matchAll(textNodeRegex)) {
    const fullMatch = match[0];
    const text = match[1] ?? "";
    const index = match.index ?? 0;
    replaced += protectedHtml.slice(cursor, index);
    replaced += `>${await replaceEmojiText(text)}<`;
    cursor = index + fullMatch.length;
  }
  replaced += protectedHtml.slice(cursor);

  return protectedBlocks.reduce((current, block, index) => {
    return current.replace(`%%FORGE_PROTECTED_BLOCK_${index}%%`, block);
  }, replaced);
}

async function replaceEmojiText(text: string): Promise<string> {
  let result = "";
  let cursor = 0;
  const regex = emojiRegex();
  for (const match of text.matchAll(regex)) {
    const emoji = match[0];
    const index = match.index ?? 0;
    result += escapeHtml(text.slice(cursor, index));
    result += await renderEmojiImage(emoji);
    cursor = index + emoji.length;
  }
  result += escapeHtml(text.slice(cursor));
  return result;
}

async function renderEmojiImage(emoji: string): Promise<string> {
  const dataUri = await getEmojiDataUri(emoji);
  if (!dataUri) return escapeHtml(emoji);
  return `<img class="forge-emoji" alt="${escapeHtmlAttribute(emoji)}" role="img" src="${dataUri}">`;
}

async function getEmojiDataUri(emoji: string): Promise<string | undefined> {
  const candidates = getEmojiAssetNames(emoji);
  for (const candidate of candidates) {
    if (!emojiPngCache.has(candidate)) {
      emojiPngCache.set(candidate, await readEmojiPng(candidate));
    }
    const dataUri = emojiPngCache.get(candidate);
    if (dataUri) return dataUri;
  }
  return undefined;
}

async function readEmojiPng(assetName: string): Promise<string | undefined> {
  try {
    const buffer = await readFile(path.join(emojiDataPackageDir, "img", "twitter", "64", `${assetName}.png`));
    return `data:image/png;base64,${buffer.toString("base64")}`;
  } catch {
    return undefined;
  }
}

function getEmojiAssetNames(emoji: string): string[] {
  const codepoints = Array.from(emoji).map((char) => char.codePointAt(0)?.toString(16)).filter((value): value is string => Boolean(value));
  const normalized = codepoints.filter((codepoint) => codepoint !== "fe0f");
  return [...new Set([
    codepoints.join("-"),
    normalized.join("-")
  ].filter(Boolean))];
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeHtmlAttribute(value: string): string {
  return escapeHtml(value).replaceAll('"', "&quot;");
}

export async function validateInput(input: string): Promise<void> {
  if (!(await pathExists(input))) {
    throw new Error(`Input does not exist: ${input}`);
  }
}
