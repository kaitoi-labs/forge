import { parse, type DefaultTreeAdapterTypes } from "parse5";

// Forge edits HTML by splicing the original source at offsets parse5 reports, so every byte
// it doesn't mean to change (formatting, entities, inline scripts) survives untouched.

export type HtmlDocument = DefaultTreeAdapterTypes.Document;
export type HtmlElement = DefaultTreeAdapterTypes.Element;
export type HtmlNode = DefaultTreeAdapterTypes.Node;

export interface SourceEdit {
  start: number;
  end: number;
  text: string;
}

const htmlNamespace = "http://www.w3.org/1999/xhtml";

export function parseHtml(html: string): HtmlDocument {
  return parse(html, { sourceCodeLocationInfo: true });
}

export function applyEdits(source: string, edits: SourceEdit[]): string {
  const ordered = [...edits].sort((a, b) => b.start - a.start || b.end - a.end);
  let result = source;
  for (const edit of ordered) {
    result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  }
  return result;
}

export function isElement(node: HtmlNode): node is HtmlElement {
  return "tagName" in node;
}

export function isHtmlElement(node: HtmlNode): node is HtmlElement {
  return isElement(node) && node.namespaceURI === htmlNamespace;
}

export function childNodes(node: HtmlNode): HtmlNode[] {
  return "childNodes" in node ? node.childNodes : [];
}

/** Depth-first, document order. Returning false from the visitor skips that node's children. */
export function walk(node: HtmlNode, visit: (node: HtmlNode) => boolean | void): void {
  for (const child of childNodes(node)) {
    if (visit(child) === false) continue;
    walk(child, visit);
  }
}

export function findElements(root: HtmlNode, predicate: (element: HtmlElement) => boolean): HtmlElement[] {
  const found: HtmlElement[] = [];
  walk(root, (node) => {
    if (isElement(node) && predicate(node)) found.push(node);
  });
  return found;
}

export function findElement(root: HtmlNode, tagName: string): HtmlElement | undefined {
  return findElements(root, (element) => element.tagName === tagName)[0];
}

export function getAttribute(element: HtmlElement, name: string): string | undefined {
  return element.attrs.find((attr) => qualifiedName(attr) === name)?.value;
}

/** Raw source text of an element's text children (for <style> and <script>). */
export function textContentRange(element: HtmlElement): { start: number; end: number } | undefined {
  const texts = childNodes(element).filter((child) => child.nodeName === "#text" && child.sourceCodeLocation);
  const first = texts[0]?.sourceCodeLocation;
  const last = texts.at(-1)?.sourceCodeLocation;
  return first && last ? { start: first.startOffset, end: last.endOffset } : undefined;
}

/** Source range of the whole attribute (`name="value"`). */
export function attributeRange(element: HtmlElement, name: string): { start: number; end: number } | undefined {
  const attrs = element.sourceCodeLocation?.attrs;
  const location = attrs?.[name];
  return location ? { start: location.startOffset, end: location.endOffset } : undefined;
}

/** Source range of an attribute's value, excluding quotes. */
export function attributeValueRange(source: string, element: HtmlElement, name: string): { start: number; end: number } | undefined {
  const range = attributeRange(element, name);
  if (!range) return undefined;
  const text = source.slice(range.start, range.end);
  const equals = text.indexOf("=");
  if (equals === -1) return undefined;
  let start = equals + 1;
  while (start < text.length && /\s/.test(text[start] ?? "")) start += 1;
  const quote = text[start];
  if (quote === "\"" || quote === "'") {
    const close = text.indexOf(quote, start + 1);
    return { start: range.start + start + 1, end: range.start + (close === -1 ? text.length : close) };
  }
  return { start: range.start + start, end: range.end };
}

export function escapeAttribute(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("\"", "&quot;");
}

function qualifiedName(attr: { name: string; prefix?: string }): string {
  return attr.prefix ? `${attr.prefix}:${attr.name}` : attr.name;
}

export { htmlNamespace };
