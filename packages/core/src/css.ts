// Just enough CSS reading to find a page's initial html/body styles. Not a general parser.

export interface CssRule {
  selectors: string[];
  declarations: Array<{ name: string; value: string }>;
}

/** Replaces comments with spaces so offsets into the original text stay valid. */
export function blankCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, (comment) => " ".repeat(comment.length));
}

/**
 * Style rules at the top level of a stylesheet, in source order. Rules inside at-rule blocks
 * (@media, @supports, ...) are skipped: they only apply conditionally.
 */
export function topLevelRules(css: string): CssRule[] {
  const text = blankCssComments(css);
  const rules: CssRule[] = [];
  let index = 0;

  while (index < text.length) {
    const open = text.indexOf("{", index);
    if (open === -1) break;
    const prelude = text.slice(index, open);
    const atRule = prelude.lastIndexOf("@") !== -1 && /@[\w-]+[^;]*$/.test(prelude);
    const close = findBlockEnd(text, open);
    if (!atRule) {
      const selectorText = prelude.slice(prelude.lastIndexOf(";") + 1).trim();
      rules.push({
        selectors: splitTopLevel(selectorText, ",").map(normalizeSelector).filter(Boolean),
        declarations: parseDeclarations(text.slice(open + 1, close))
      });
    }
    index = close + 1;
  }

  return rules;
}

export function parseDeclarations(block: string): Array<{ name: string; value: string }> {
  return splitTopLevel(blankCssComments(block), ";")
    .map((declaration) => {
      const colon = declaration.indexOf(":");
      if (colon === -1) return undefined;
      return {
        name: declaration.slice(0, colon).trim().toLowerCase(),
        value: declaration.slice(colon + 1).replace(/!important\s*$/i, "").trim()
      };
    })
    .filter((declaration): declaration is { name: string; value: string } => Boolean(declaration?.name && declaration.value));
}

/** Splits on a separator that isn't nested inside parentheses or quotes. */
export function splitTopLevel(value: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | undefined;
  let start = 0;
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (quote) {
      if (char === "\\") index += 1;
      else if (char === quote) quote = undefined;
    } else if (char === "\"" || char === "'") {
      quote = char;
    } else if (char === "(") {
      depth += 1;
    } else if (char === ")") {
      depth = Math.max(0, depth - 1);
    } else if (depth === 0 && (separator === " " ? /\s/.test(char ?? "") : char === separator)) {
      parts.push(value.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(value.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
}

/** Resolves `var(--name, fallback)` against the given custom properties, one level deep. */
export function resolveCssVariables(value: string, variables: Map<string, string>): string {
  return value.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\)[^()]*)*))?\)/g, (_match, name: string, fallback?: string) => {
    return variables.get(name) ?? fallback?.trim() ?? "";
  });
}

/** The first color in a CSS value, as #rrggbb. Gradients yield their first color stop. */
export function firstCssColor(value: string): string | undefined {
  const pattern = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\([^)]*\)|\b(?:white|black)\b/gi;
  for (const match of value.matchAll(pattern)) {
    const color = parseCssColor(match[0]);
    if (color) return color;
  }
  return undefined;
}

export function parseCssColor(input: string): string | undefined {
  const value = input.trim().toLowerCase();
  if (value === "white") return "#ffffff";
  if (value === "black") return "#000000";

  const hex = value.match(/^#([0-9a-f]{3,8})$/)?.[1];
  if (hex) {
    if (hex.length === 3 || hex.length === 4) {
      if (hex.length === 4 && hex[3] === "0") return undefined;
      return `#${[...hex.slice(0, 3)].map((digit) => digit + digit).join("")}`;
    }
    if (hex.length === 6) return `#${hex}`;
    if (hex.length === 8) return hex.slice(6) === "00" ? undefined : `#${hex.slice(0, 6)}`;
    return undefined;
  }

  const fn = value.match(/^(rgba?|hsla?|oklch)\((.*)\)$/);
  if (!fn) return undefined;
  const [channelsPart, alphaPart] = (fn[2] ?? "").split("/");
  const parts = (channelsPart ?? "").split(/[\s,]+/).filter(Boolean);
  const alphaText = alphaPart?.trim() ?? (parts.length === 4 ? parts[3] : undefined);
  if (alphaText !== undefined && parseNumber(alphaText, 1) === 0) return undefined;
  const [a, b, c] = parts;
  if (a === undefined || b === undefined || c === undefined) return undefined;

  switch (fn[1]) {
    case "rgb":
    case "rgba":
      return toHex(parseNumber(a, 255), parseNumber(b, 255), parseNumber(c, 255));
    case "hsl":
    case "hsla":
      return hslToHex(parseFloat(a), parseNumber(b, 1), parseNumber(c, 1));
    default:
      // oklch(L C H): L as 0-1 or %, C where 100% = 0.4, H in degrees.
      return oklchToHex(parseNumber(a, 1), parseNumber(b, 0.4) || 0, parseFloat(c));
  }
}

function parseNumber(text: string, percentScale: number): number {
  return text.endsWith("%") ? (parseFloat(text) / 100) * percentScale : parseFloat(text);
}

function hslToHex(hue: number, saturation: number, lightness: number): string {
  const s = saturation > 1 ? saturation / 100 : saturation;
  const l = lightness > 1 ? lightness / 100 : lightness;
  const k = (n: number) => (n + hue / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return toHex(f(0) * 255, f(8) * 255, f(4) * 255);
}

function oklchToHex(lightness: number, chroma: number, hueDegrees: number): string {
  const hue = (Number.isFinite(hueDegrees) ? hueDegrees : 0) * Math.PI / 180;
  const a = chroma * Math.cos(hue);
  const b = chroma * Math.sin(hue);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  ];
  const [r, g, bl] = linear.map((channel) => {
    const value = channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055;
    return value * 255;
  });
  return toHex(r ?? 0, g ?? 0, bl ?? 0);
}

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((channel) => Math.round(Math.max(0, Math.min(255, channel))).toString(16).padStart(2, "0")).join("")}`;
}

function normalizeSelector(selector: string): string {
  return selector.trim().replace(/\s*>\s*/g, " > ").replace(/\s+/g, " ").toLowerCase();
}

function findBlockEnd(text: string, open: number): number {
  let depth = 0;
  for (let index = open; index < text.length; index += 1) {
    if (text[index] === "{") depth += 1;
    else if (text[index] === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return text.length;
}
