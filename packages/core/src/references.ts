import { copyFile, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { ensureDir, writeTextFile } from "@kaitoi/forge-shared";
import { blankCssComments } from "./css.js";
import {
  applyEdits,
  attributeValueRange,
  findElements,
  getAttribute,
  isElement,
  parseHtml,
  textContentRange,
  type HtmlElement,
  type SourceEdit
} from "./html-dom.js";

// A single exported HTML file can still load local files by relative path (scripts,
// stylesheets, images, fonts). Forge copies those into the app and rewrites references
// that would otherwise point outside the bundle, so the app doesn't silently lose them.

export const externalAssetsDir = "_forge_external";

export interface AssetReference {
  /** Offsets of the URL in the referring file's text. */
  start: number;
  end: number;
  /** The URL as written. */
  raw: string;
  /** Absolute path the URL resolves to. */
  target: string;
  /** Resolved path relative to the web root, as the browser would compute it. */
  naturalWebPath: string;
  /** Query and fragment, preserved on rewrite. */
  suffix: string;
}

export interface AssetFile {
  path: string;
  webPath: string;
  kind: "html" | "css" | "js" | "other";
  text?: string;
  references: AssetReference[];
}

export interface LocalAssets {
  baseDir: string;
  entry: AssetFile;
  files: AssetFile[];
  missing: Array<{ referrer: string; raw: string; target: string }>;
}

const urlAttributes: Record<string, string[]> = {
  script: ["src"],
  link: ["href"],
  img: ["src", "srcset"],
  source: ["src", "srcset"],
  video: ["src", "poster"],
  audio: ["src"],
  track: ["src"],
  embed: ["src"],
  object: ["data"],
  iframe: ["src"],
  input: ["src"],
  image: ["href", "xlink:href"],
  use: ["href", "xlink:href"],
  feimage: ["href", "xlink:href"]
};

const scriptTypes = new Set(["", "module", "text/javascript", "application/javascript"]);

export async function collectLocalAssets(options: { htmlFile: string; html: string; baseDir: string }): Promise<LocalAssets> {
  const baseDir = path.resolve(options.baseDir);
  const entry: AssetFile = { path: path.resolve(options.htmlFile), webPath: "index.html", kind: "html", text: options.html, references: [] };
  const files = new Map<string, AssetFile>();
  const missing = new Map<string, { referrer: string; raw: string; target: string }>();
  const queue: AssetFile[] = [entry];

  while (queue.length > 0) {
    const file = queue.shift() as AssetFile;
    const found = file.kind === "html"
      ? scanHtml(file.text ?? "")
      : file.kind === "css"
        ? scanCss(file.text ?? "", 0)
        : file.kind === "js"
          ? scanJs(file.text ?? "", 0)
          : [];

    for (const candidate of found) {
      const reference = resolveReference(candidate, file, baseDir);
      if (!reference) continue;
      if (!(await isFile(reference.target))) {
        missing.set(reference.target, { referrer: file.path, raw: reference.raw, target: reference.target });
        continue;
      }
      file.references.push(reference);
      if (files.has(reference.target) || reference.target === entry.path) continue;
      const kind = kindOf(reference.target);
      const asset: AssetFile = {
        path: reference.target,
        webPath: webPathFor(baseDir, reference.target),
        kind,
        text: kind === "css" || kind === "js" ? await readFile(reference.target, "utf8") : undefined,
        references: []
      };
      files.set(reference.target, asset);
      queue.push(asset);
    }
  }

  return { baseDir, entry, files: [...files.values()], missing: [...missing.values()] };
}

/**
 * Writes referenced files into the web directory and returns the entry HTML with references
 * rewritten where needed. With a directory input, files inside it were already copied.
 */
export async function writeLocalAssets(assets: LocalAssets, webDir: string, options: { inputIsDirectory: boolean }): Promise<string> {
  for (const file of assets.files) {
    const destination = path.join(webDir, ...file.webPath.split("/"));
    const rewritten = file.text === undefined ? undefined : rewriteReferences(file, assets.baseDir);
    const changed = rewritten !== undefined && rewritten !== file.text;
    const alreadyCopied = options.inputIsDirectory && !file.webPath.startsWith(`${externalAssetsDir}/`);
    if (alreadyCopied && !changed) continue;

    await ensureDir(path.dirname(destination));
    if (rewritten !== undefined) {
      await writeTextFile(destination, rewritten);
    } else {
      await copyFile(file.path, destination);
    }
  }
  return rewriteReferences(assets.entry, assets.baseDir);
}

export function describeMissingAssets(assets: LocalAssets): string[] {
  return assets.missing.map(({ referrer, raw, target }) => (
    `${path.basename(referrer)} references ${raw}, but ${target} doesn't exist. The app is packaged without it.`
  ));
}

function rewriteReferences(file: AssetFile, baseDir: string): string {
  const text = file.text ?? "";
  const edits: SourceEdit[] = [];
  for (const reference of file.references) {
    const targetWebPath = webPathFor(baseDir, reference.target);
    if (targetWebPath === reference.naturalWebPath) continue;
    const relative = path.posix.relative(path.posix.dirname(file.webPath), targetWebPath);
    edits.push({ start: reference.start, end: reference.end, text: encodeWebPath(relative) + reference.suffix });
  }
  return edits.length > 0 ? applyEdits(text, edits) : text;
}

interface Candidate {
  start: number;
  end: number;
  raw: string;
}

function resolveReference(candidate: Candidate, referrer: AssetFile, baseDir: string): AssetReference | undefined {
  const raw = candidate.raw.trim();
  if (!isLocalUrl(raw)) return undefined;
  const leading = candidate.raw.indexOf(raw);
  const split = raw.search(/[?#]/);
  const urlPath = split === -1 ? raw : raw.slice(0, split);
  const suffix = split === -1 ? "" : raw.slice(split);
  if (!urlPath) return undefined;

  const decoded = safeDecode(urlPath.replaceAll("&amp;", "&"));
  const rootRelative = decoded.startsWith("/");
  const target = rootRelative
    ? path.join(baseDir, ...decoded.split("/"))
    : path.resolve(path.dirname(referrer.path), ...decoded.split("/"));
  const naturalWebPath = rootRelative
    ? path.posix.normalize(decoded.replace(/^\/+/, ""))
    : clampToRoot(path.posix.normalize(path.posix.join(path.posix.dirname(referrer.webPath), decoded)));

  return {
    start: candidate.start + leading,
    end: candidate.start + leading + urlPath.length + suffix.length,
    raw,
    target,
    naturalWebPath,
    suffix
  };
}

function scanHtml(html: string): Candidate[] {
  const document = parseHtml(html);
  const candidates: Candidate[] = [];

  for (const element of findElements(document, () => true)) {
    const tag = element.tagName.toLowerCase();
    for (const attribute of urlAttributes[tag] ?? []) {
      const range = attributeValueRange(html, element, attribute);
      if (!range) continue;
      const value = html.slice(range.start, range.end);
      if (attribute === "srcset") {
        candidates.push(...scanSrcset(value, range.start));
      } else {
        candidates.push({ start: range.start, end: range.end, raw: value });
      }
    }

    const style = attributeValueRange(html, element, "style");
    if (style) candidates.push(...scanCss(html.slice(style.start, style.end), style.start));

    if (tag === "style" || (tag === "script" && isScript(element))) {
      const content = textContentRange(element);
      if (!content) continue;
      const text = html.slice(content.start, content.end);
      candidates.push(...(tag === "style" ? scanCss(text, content.start) : scanJs(text, content.start)));
    }
  }

  return candidates;
}

function isScript(element: HtmlElement): boolean {
  if (!isElement(element) || getAttribute(element, "src") !== undefined) return false;
  return scriptTypes.has((getAttribute(element, "type") ?? "").trim().toLowerCase());
}

function scanSrcset(value: string, offset: number): Candidate[] {
  const candidates: Candidate[] = [];
  let index = 0;
  while (index < value.length) {
    while (index < value.length && /[\s,]/.test(value[index] ?? "")) index += 1;
    const start = index;
    while (index < value.length && !/\s/.test(value[index] ?? "")) index += 1;
    let end = index;
    while (end > start && value[end - 1] === ",") end -= 1;
    if (end > start) candidates.push({ start: offset + start, end: offset + end, raw: value.slice(start, end) });
    if (end < index) continue;
    while (index < value.length && value[index] !== ",") index += 1;
  }
  return candidates;
}

function scanCss(css: string, offset: number): Candidate[] {
  const text = blankCssComments(css);
  const pattern = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]*))\s*\)|@import\s+(?:"([^"]*)"|'([^']*)')/dgi;
  return [...text.matchAll(pattern)].flatMap((match) => candidateFromGroups(match, css, offset));
}

function scanJs(js: string, offset: number): Candidate[] {
  const pattern = /\b(?:import|export)\s*(?:[\w*${}\s,]+?\s*from\s*)?["'](\.{0,2}\/[^"'\n]+)["']|\bimport\s*\(\s*["'](\.{0,2}\/[^"'\n]+)["']\s*\)/dg;
  return [...js.matchAll(pattern)].flatMap((match) => candidateFromGroups(match, js, offset));
}

function candidateFromGroups(match: RegExpExecArray | RegExpMatchArray, source: string, offset: number): Candidate[] {
  const indices = (match as RegExpMatchArray & { indices?: Array<[number, number] | undefined> }).indices;
  for (let group = 1; group < match.length; group += 1) {
    const span = indices?.[group];
    if (match[group] !== undefined && span) {
      return [{ start: offset + span[0], end: offset + span[1], raw: source.slice(span[0], span[1]) }];
    }
  }
  return [];
}

function isLocalUrl(url: string): boolean {
  if (!url || url.startsWith("#") || url.startsWith("//")) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return false;
  return !url.includes("${") && !url.includes("{{");
}

function webPathFor(baseDir: string, target: string): string {
  const segments = path.relative(baseDir, target).split(path.sep);
  return segments[0] === ".."
    ? [externalAssetsDir, ...segments.map((segment) => segment === ".." ? "__" : segment)].join("/")
    : segments.join("/");
}

function clampToRoot(webPath: string): string {
  return webPath.replace(/^(?:\.\.\/)+/, "").replace(/^\.\.$/, "");
}

function encodeWebPath(webPath: string): string {
  return webPath.split("/").map((segment) => encodeURIComponent(segment)).join("/");
}

function kindOf(file: string): AssetFile["kind"] {
  const extension = path.extname(file).toLowerCase();
  if (extension === ".css") return "css";
  if (extension === ".js" || extension === ".mjs") return "js";
  return "other";
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

async function isFile(target: string): Promise<boolean> {
  try {
    return (await stat(target)).isFile();
  } catch {
    return false;
  }
}
