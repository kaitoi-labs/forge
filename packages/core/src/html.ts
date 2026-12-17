import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import emojiRegex from "emoji-regex";
import { copyDir, ensureDir, ForgeError, isDirectory, pathExists, readTextFile, writeTextFile } from "@kaitoi/forge-shared";
import { firstCssColor, resolveCssVariables, splitTopLevel, topLevelRules } from "./css.js";
import {
  applyEdits,
  attributeRange,
  childNodes,
  escapeAttribute,
  findElement,
  findElements,
  getAttribute,
  isElement,
  isHtmlElement,
  parseHtml,
  textContentRange,
  walk,
  type HtmlDocument,
  type HtmlElement,
  type SourceEdit
} from "./html-dom.js";
import { collectLocalAssets, describeMissingAssets, writeLocalAssets } from "./references.js";

const require = createRequire(import.meta.url);
const emojiDataPackageDir = path.dirname(require.resolve("emoji-datasource-twitter/package.json"));
const emojiPngCache = new Map<string, string | undefined>();

export interface PackageHtmlOptions {
  input: string;
  webDir: string;
  startupSplash?: string;
  /** Background from config. Painted only when the page doesn't set one itself. */
  backgroundColor?: string;
  /** Launch screen color, shown behind the startup splash image. */
  launchBackgroundColor?: string;
}

export interface PackageHtmlResult {
  /** Problems the user should hear about, such as referenced files that don't exist. */
  warnings: string[];
  /** Local files the page references, outside the HTML itself. */
  localFiles: string[];
}

export interface RewriteHtmlOptions {
  backgroundColor?: string;
  launchBackgroundColor?: string;
  startupSplashUrl?: string;
}

export async function packageHtmlApp(options: PackageHtmlOptions): Promise<PackageHtmlResult> {
  await ensureDir(options.webDir);
  const startupSplashUrl = await copyStartupSplash(options);
  const inputIsDirectory = await isDirectory(options.input);
  const htmlFile = inputIsDirectory ? path.join(options.input, "index.html") : options.input;

  if (inputIsDirectory) {
    await copyDir(options.input, options.webDir);
    if (!(await pathExists(htmlFile))) {
      return { warnings: [`${options.input} has no index.html, so Forge couldn't prepare it for mobile.`], localFiles: [] };
    }
  }

  const html = await readTextFile(htmlFile);
  const assets = await collectLocalAssets({ htmlFile, html, baseDir: inputIsDirectory ? options.input : path.dirname(htmlFile) });
  const bundled = await writeLocalAssets(assets, options.webDir, { inputIsDirectory });
  const rewritten = await inlineEmojiImages(rewriteHtmlForCapacitor(bundled, {
    backgroundColor: options.backgroundColor,
    launchBackgroundColor: options.launchBackgroundColor,
    startupSplashUrl
  }));
  await writeTextFile(path.join(options.webDir, "index.html"), rewritten);

  return { warnings: describeMissingAssets(assets), localFiles: assets.files.map((file) => file.path) };
}

/** Local files an input references, and warnings about missing ones, without writing anything. */
export async function inspectLocalAssets(input: string): Promise<PackageHtmlResult> {
  const inputIsDirectory = await isDirectory(input);
  const htmlFile = inputIsDirectory ? path.join(input, "index.html") : input;
  if (!(await pathExists(htmlFile))) return { warnings: [], localFiles: [] };
  const assets = await collectLocalAssets({ htmlFile, html: await readTextFile(htmlFile), baseDir: inputIsDirectory ? input : path.dirname(htmlFile) });
  return { warnings: describeMissingAssets(assets), localFiles: assets.files.map((file) => file.path) };
}

export function rewriteHtmlForCapacitor(html: string, options: RewriteHtmlOptions = {}): string {
  const document = parseHtml(html);
  const styles = readRootStyles(document, html);
  const edits: SourceEdit[] = [];
  const head: string[] = ["<meta name=\"forge-packaged\" content=\"local-capacitor-bundle\">"];

  const viewport = findElements(document, (element) => element.tagName === "meta" && getAttribute(element, "name")?.toLowerCase() === "viewport")[0];
  const viewportContent = viewport ? getAttribute(viewport, "content") : undefined;
  if (!viewport) {
    head.push("<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">");
  } else if (!/viewport-fit\s*=/i.test(viewportContent ?? "")) {
    const content = viewportContent?.trim() ? `${viewportContent.trim()}, viewport-fit=cover` : "width=device-width, initial-scale=1, viewport-fit=cover";
    const range = attributeRange(viewport, "content");
    const startTag = viewport.sourceCodeLocation?.startTag;
    if (range) {
      edits.push({ start: range.start, end: range.end, text: `content="${escapeAttribute(content)}"` });
    } else if (startTag) {
      const insertAt = html.slice(startTag.startOffset, startTag.endOffset).endsWith("/>") ? startTag.endOffset - 2 : startTag.endOffset - 1;
      edits.push({ start: insertAt, end: insertAt, text: ` content="${escapeAttribute(content)}"` });
    }
  }

  const hasThemeColor = findElements(document, (element) => element.tagName === "meta" && getAttribute(element, "name")?.toLowerCase() === "theme-color").length > 0;
  const themeColor = styles.backgroundColor ?? options.backgroundColor ?? options.launchBackgroundColor;
  if (!hasThemeColor && themeColor) {
    head.push(`<meta name="theme-color" content="${escapeAttribute(themeColor)}">`);
  }

  const css: string[] = [];
  if (options.backgroundColor && !styles.hasBackground) {
    css.push(`html { background: ${options.backgroundColor}; }`);
  }
  // A page that opts into viewport-fit=cover or reads the safe-area insets lays itself out
  // around the notch already. Padding it again pushes content down and clips the bottom.
  const handlesSafeArea = /viewport-fit\s*=\s*cover/i.test(viewportContent ?? "") || /(?:env|constant)\(\s*safe-area-inset-/i.test(html);
  if (!handlesSafeArea) {
    const padding = styles.bodyPadding;
    css.push(`body {
        padding-top: calc(${padding.top} + env(safe-area-inset-top)) !important;
        padding-right: calc(${padding.right} + env(safe-area-inset-right)) !important;
        padding-bottom: calc(${padding.bottom} + env(safe-area-inset-bottom)) !important;
        padding-left: calc(${padding.left} + env(safe-area-inset-left)) !important;
      }`);
  }
  css.push(`img.forge-emoji {
        display: inline-block;
        width: 1em;
        height: 1em;
        vertical-align: -0.12em;
      }`);
  if (options.startupSplashUrl) {
    css.push(`#forge-startup-splash {
        position: fixed;
        inset: 0;
        z-index: 2147483647;
        background: ${options.launchBackgroundColor ?? options.backgroundColor ?? "#000000"} url("${options.startupSplashUrl}") center / cover no-repeat;
        pointer-events: none;
        animation: forge-startup-splash-hide 400ms ease-out 250ms forwards;
      }

      @keyframes forge-startup-splash-hide {
        to {
          opacity: 0;
          visibility: hidden;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        #forge-startup-splash {
          animation-duration: 1ms;
        }
      }`);
  }

  head.push(`<style id="forge-mobile-shell">
      ${css.join("\n\n      ")}
    </style>`);
  const headInsert = headInsertionOffset(document);
  edits.push({ start: headInsert, end: headInsert, text: `\n    ${head.join("\n    ")}\n` });

  if (options.startupSplashUrl) {
    const bodyInsert = bodyInsertionOffset(document, html);
    edits.push({ start: bodyInsert, end: bodyInsert, text: "<div id=\"forge-startup-splash\" aria-hidden=\"true\"></div>" });
  }

  return applyEdits(html, edits);
}

/** The page's initial background color, from its html/body styles, as #rrggbb. */
export function inferInitialBackgroundColor(html: string): string | undefined {
  return readRootStyles(parseHtml(html), html).backgroundColor;
}

interface RootStyles {
  hasBackground: boolean;
  backgroundColor?: string;
  bodyPadding: { top: string; right: string; bottom: string; left: string };
}

/**
 * Reads the top-level rules that target html, :root and body from inline <style> elements
 * and style attributes, in cascade order (later wins; style attributes last).
 */
function readRootStyles(document: HtmlDocument, html: string): RootStyles {
  const bodyDeclarations: Array<{ name: string; value: string }> = [];
  const htmlDeclarations: Array<{ name: string; value: string }> = [];
  const variables = new Map<string, string>();

  const collect = (declarations: Array<{ name: string; value: string }>, target: Array<{ name: string; value: string }>) => {
    for (const declaration of declarations) {
      if (declaration.name.startsWith("--")) variables.set(declaration.name, declaration.value);
      target.push(declaration);
    }
  };

  for (const style of findElements(document, (element) => element.tagName === "style" && isHtmlElement(element))) {
    const range = textContentRange(style);
    if (!range) continue;
    for (const rule of topLevelRules(html.slice(range.start, range.end))) {
      if (rule.selectors.some((selector) => selector === "html" || selector === ":root")) collect(rule.declarations, htmlDeclarations);
      if (rule.selectors.some((selector) => selector === "body" || selector === "html body" || selector === "html > body")) collect(rule.declarations, bodyDeclarations);
    }
  }

  const htmlElement = findElement(document, "html");
  const bodyElement = findElement(document, "body");
  const inline = (element: HtmlElement | undefined) => {
    const style = element ? getAttribute(element, "style") : undefined;
    return style ? topLevelRules(`x{${style}}`)[0]?.declarations ?? [] : [];
  };
  collect(inline(htmlElement), htmlDeclarations);
  collect(inline(bodyElement), bodyDeclarations);

  const lastBackground = (declarations: Array<{ name: string; value: string }>) => (
    declarations.filter((declaration) => declaration.name === "background" || declaration.name === "background-color").at(-1)?.value
  );
  const isPainted = (value: string | undefined) => Boolean(value && !/^(?:none|transparent|initial|unset|inherit)$/i.test(value.trim()));
  const colorOf = (value: string | undefined) => (value ? firstCssColor(resolveCssVariables(value, variables)) : undefined);

  const bodyBackground = lastBackground(bodyDeclarations);
  const htmlBackground = lastBackground(htmlDeclarations);

  return {
    hasBackground: isPainted(bodyBackground) || isPainted(htmlBackground),
    backgroundColor: colorOf(bodyBackground) ?? colorOf(htmlBackground),
    bodyPadding: readPadding(bodyDeclarations)
  };
}

function readPadding(declarations: Array<{ name: string; value: string }>): RootStyles["bodyPadding"] {
  const padding = { top: "0px", right: "0px", bottom: "0px", left: "0px" };
  for (const { name, value } of declarations) {
    if (name === "padding") {
      const parts = splitTopLevel(value, " ");
      const [top, right = top, bottom = top, left = right] = parts;
      if (top) Object.assign(padding, { top, right, bottom, left });
    } else if (name === "padding-top" || name === "padding-right" || name === "padding-bottom" || name === "padding-left") {
      padding[name.slice("padding-".length) as keyof typeof padding] = value;
    }
  }
  return padding;
}

/** Just before </head>, falling back sensibly when the source omits head tags. */
function headInsertionOffset(document: HtmlDocument): number {
  const head = findElement(document, "head");
  const location = head?.sourceCodeLocation;
  if (location?.endTag) return location.endTag.startOffset;
  const lastChild = head ? [...childNodes(head)].reverse().find((child) => child.sourceCodeLocation) : undefined;
  if (lastChild?.sourceCodeLocation) return lastChild.sourceCodeLocation.endOffset;
  if (location?.startTag) return location.startTag.endOffset;
  const htmlStart = findElement(document, "html")?.sourceCodeLocation?.startTag;
  if (htmlStart) return htmlStart.endOffset;
  const doctype = childNodes(document).find((node) => node.nodeName === "#documentType")?.sourceCodeLocation;
  return doctype ? doctype.endOffset : 0;
}

function bodyInsertionOffset(document: HtmlDocument, html: string): number {
  const body = findElement(document, "body");
  const startTag = body?.sourceCodeLocation?.startTag;
  if (startTag) return startTag.endOffset;
  const firstChild = body ? childNodes(body).find((child) => child.sourceCodeLocation) : undefined;
  return firstChild?.sourceCodeLocation?.startOffset ?? html.length;
}

async function copyStartupSplash(options: PackageHtmlOptions): Promise<string | undefined> {
  if (!options.startupSplash || !(await pathExists(options.startupSplash))) {
    return undefined;
  }

  const splashFileName = "forge-splash.png";
  await copyDir(options.startupSplash, path.join(options.webDir, splashFileName));
  return splashFileName;
}

// Elements whose text must not gain child elements: raw text (script, style...), escapable
// raw text (title, textarea), and select-family elements where the parser drops <img>.
const emojiSkipTags = new Set([
  "script", "style", "title", "textarea", "noscript", "iframe", "noembed", "noframes", "xmp", "plaintext",
  "option", "optgroup", "select", "datalist", "template"
]);

/**
 * Replaces emoji in visible HTML text with local Twemoji images. Only real text nodes are
 * touched, and their source is kept as written (entities included); everything else in the
 * document, including scripts and attributes, is left byte for byte.
 */
export async function inlineEmojiImages(html: string): Promise<string> {
  const document = parseHtml(html);
  const ranges: Array<{ start: number; end: number }> = [];

  walk(document, (node) => {
    if (isElement(node)) {
      return isHtmlElement(node) && !emojiSkipTags.has(node.tagName);
    }
    if (node.nodeName === "#text" && node.sourceCodeLocation) {
      ranges.push({ start: node.sourceCodeLocation.startOffset, end: node.sourceCodeLocation.endOffset });
    }
    return true;
  });

  const edits: SourceEdit[] = [];
  for (const range of ranges) {
    const text = html.slice(range.start, range.end);
    const replaced = await replaceEmojiText(text);
    if (replaced !== text) edits.push({ ...range, text: replaced });
  }
  return edits.length > 0 ? applyEdits(html, edits) : html;
}

async function replaceEmojiText(text: string): Promise<string> {
  let result = "";
  let cursor = 0;
  for (const match of text.matchAll(emojiRegex())) {
    const emoji = match[0];
    const index = match.index ?? 0;
    result += text.slice(cursor, index);
    result += await renderEmojiImage(emoji);
    cursor = index + emoji.length;
  }
  return result + text.slice(cursor);
}

async function renderEmojiImage(emoji: string): Promise<string> {
  const dataUri = await getEmojiDataUri(emoji);
  if (!dataUri) return emoji;
  return `<img class="forge-emoji" alt="${escapeAttribute(emoji)}" role="img" src="${dataUri}">`;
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

export async function validateInput(input: string): Promise<void> {
  if (!(await pathExists(input))) {
    throw new ForgeError(`Input does not exist: ${input}`, {
      code: "INPUT_NOT_FOUND",
      suggestion: "Pass the web app's HTML file, or the folder with its index.html (for example a build's dist folder), with --input or as the first argument."
    });
  }
}
