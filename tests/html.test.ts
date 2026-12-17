import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { inferInitialBackgroundColor, inlineEmojiImages, packageHtmlApp, rewriteHtmlForCapacitor } from "@kaitoi/forge-core";

const withoutDataUris = (html: string) => html.replace(/data:image\/png;base64,[^"]+/g, "DATA");

describe("html packaging", () => {
  it("injects packaging metadata without inline script", () => {
    const html = rewriteHtmlForCapacitor("<html><head><title>x</title></head><body style=\"padding: 12px\"></body></html>");
    expect(html).toContain("forge-packaged");
    expect(html).toContain("viewport-fit=cover");
    expect(html).toContain("calc(12px + env(safe-area-inset-top))");
    expect(html).not.toContain("<script");
  });

  it("adds viewport-fit to existing viewport tags", () => {
    const html = rewriteHtmlForCapacitor('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"></head><body></body></html>');
    expect(html).toContain('content="width=device-width, initial-scale=1.0, viewport-fit=cover"');
  });

  it("injects a startup splash overlay when a splash URL is provided", () => {
    const html = rewriteHtmlForCapacitor("<html><head></head><body><main>App</main></body></html>", {
      startupSplashUrl: "forge-splash.png"
    });

    expect(html).toContain("<body><div id=\"forge-startup-splash\" aria-hidden=\"true\"></div><main>");
    expect(html).toContain("forge-splash.png");
    expect(html).toContain("forge-startup-splash-hide 400ms ease-out 250ms");
    expect(html).toContain("prefers-reduced-motion");
  });

  it("inserts into the real head and body, not lookalikes inside scripts or <header>", () => {
    const source = "<!doctype html><html><head><script>const s = \"</head><body>\";</script></head><body class=\"app\"><header>x</header></body></html>";
    const html = rewriteHtmlForCapacitor(source, { startupSplashUrl: "forge-splash.png" });
    expect(html).toContain("<script>const s = \"</head><body>\";</script>");
    expect(html.indexOf("forge-packaged")).toBeGreaterThan(html.indexOf("</script>"));
    expect(html).toContain("<body class=\"app\"><div id=\"forge-startup-splash\"");
    expect(html).toContain("<header>x</header>");
  });

  it("leaves everything outside its insertions byte for byte", () => {
    const source = "<!DOCTYPE html>\r\n<html>\r\n<head>\r\n<meta charset=\"utf-8\">\r\n<title>T &amp; U</title>\r\n</head>\r\n<body>\r\n<p>a &nbsp; b</p>\r\n</body>\r\n</html>\r\n";
    const html = rewriteHtmlForCapacitor(source);
    const inserted = html.slice(html.indexOf("\n    <meta name=\"forge-packaged\""), html.indexOf("</head>"));
    expect(html.replace(inserted, "")).toBe(source);
  });
});

describe("safe areas", () => {
  it("doesn't pad pages that already use viewport-fit=cover", () => {
    const html = rewriteHtmlForCapacitor('<html><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body></body></html>');
    expect(html).not.toContain("env(safe-area-inset-top)");
  });

  it("doesn't pad pages that lay out around safe-area insets themselves", () => {
    const html = rewriteHtmlForCapacitor("<html><head><style>.v{padding-top:calc(env(safe-area-inset-top) + 76px)}</style></head><body></body></html>");
    expect(html).toContain("viewport-fit=cover");
    expect(html.match(/env\(safe-area-inset-top\)/g)).toHaveLength(1);
  });

  it("keeps the page's own body padding when it adds safe-area padding", () => {
    const html = rewriteHtmlForCapacitor("<html><head><style>html,body{margin:0}\nbody{padding:8px calc(1rem + 2px)}</style></head><body></body></html>");
    expect(html).toContain("padding-top: calc(8px + env(safe-area-inset-top))");
    expect(html).toContain("padding-right: calc(calc(1rem + 2px) + env(safe-area-inset-right))");
  });
});

describe("page styles", () => {
  it("doesn't override the page's fonts or icon fonts", () => {
    const html = rewriteHtmlForCapacitor('<html><head><style>body{font-family:"Inter"}</style></head><body><i class="icon">home</i></body></html>');
    const shell = html.slice(html.indexOf("<style id=\"forge-mobile-shell\">"), html.indexOf("</head>"));
    expect(shell).not.toContain("font-family");
    expect(shell).not.toContain(".icon");
  });

  it("only paints the configured background on pages without their own", () => {
    const withOwn = rewriteHtmlForCapacitor("<html><head><style>body{background:#1d1d1f}</style></head><body></body></html>", { backgroundColor: "#ffffff" });
    expect(withOwn).not.toContain("html { background");
    expect(withOwn).toContain('<meta name="theme-color" content="#1d1d1f">');

    const without = rewriteHtmlForCapacitor("<html><head></head><body></body></html>", { backgroundColor: "#123456" });
    expect(without).toContain("html { background: #123456; }");
  });

  it("reads the page background in cascade order, past html,body resets", () => {
    expect(inferInitialBackgroundColor("<style>html,body{height:100%;margin:0}\nbody{background:#1d1d1f;color:#fff}</style>")).toBe("#1d1d1f");
    expect(inferInitialBackgroundColor("<style>body{background:#fff}</style>")).toBe("#ffffff");
    expect(inferInitialBackgroundColor("<style>tbody{background:#ff0000}body{background:#00ff00}</style>")).toBe("#00ff00");
    expect(inferInitialBackgroundColor("<style>body{background:#111111}@media (prefers-color-scheme: dark){body{background:#222222}}</style>")).toBe("#111111");
    expect(inferInitialBackgroundColor("<style>:root{--bg:rgb(10 20 30)}body{background:var(--bg)}</style>")).toBe("#0a141e");
    expect(inferInitialBackgroundColor("<style>body{background:linear-gradient(160deg,#f7fbff 0%,#dbeafe 100%)}</style>")).toBe("#f7fbff");
    expect(inferInitialBackgroundColor('<body style="background-color: hsl(0 0% 100%)"></body>')).toBe("#ffffff");
    expect(inferInitialBackgroundColor("<style>body{background:oklch(.165 .004 85)}</style>")).toBe("#0f0e0c");
  });
});

describe("emoji images", () => {
  it("replaces emoji with local images without touching scripts", async () => {
    const html = await inlineEmojiImages(rewriteHtmlForCapacitor('<html><head></head><body><span class="icon">✈️</span><script>const icon = "✈️";</script></body></html>'));
    expect(html).toContain("data:image/png;base64");
    expect(html).toContain("class=\"forge-emoji\"");
    expect(html).toContain("<script>const icon = \"✈️\";</script>");
  });

  it("keeps entities as written", async () => {
    expect(await inlineEmojiImages("<p>Fuel &amp; oil &nbsp;&rarr; 5&lt;6</p>")).toBe("<p>Fuel &amp; oil &nbsp;&rarr; 5&lt;6</p>");
    expect(withoutDataUris(await inlineEmojiImages("<p>A &amp; ✈️</p>"))).toBe('<p>A &amp; <img class="forge-emoji" alt="✈️" role="img" src="DATA"></p>');
  });

  it("leaves $ patterns in scripts alone", async () => {
    const source = `<p>✈️</p><script>const p = '$' + n; const r = "$$"; s.replace(/a/, "$&!"); t = \`$\\\`\`;</script>`;
    const html = await inlineEmojiImages(source);
    expect(html.slice(html.indexOf("<script>"))).toBe(source.slice(source.indexOf("<script>")));
  });

  it("leaves attributes containing > alone", async () => {
    const source = '<button onclick="go(x => x)" title="a > b">Go ✈️</button>';
    const html = withoutDataUris(await inlineEmojiImages(source));
    expect(html).toBe('<button onclick="go(x => x)" title="a > b">Go <img class="forge-emoji" alt="✈️" role="img" src="DATA"></button>');
  });

  it("leaves text that can't hold images alone", async () => {
    const source = "<html><head><title>Fly ✈️</title></head><body><textarea>hi 👋</textarea><select><option>✈️</option></select><svg><text>✈️</text></svg></body></html>";
    expect(await inlineEmojiImages(source)).toBe(source);
  });
});

describe("packageHtmlApp", () => {
  it("packages a single html file as www/index.html", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "forge-test-"));
    const input = path.join(dir, "app.html");
    const webDir = path.join(dir, "www");
    await writeFile(input, "<html><head></head><body>Hello</body></html>", "utf8");

    const result = await packageHtmlApp({ input, webDir });

    const output = await readFile(path.join(webDir, "index.html"), "utf8");
    expect(output).toContain("Hello");
    expect(output).toContain("forge-packaged");
    expect(result.warnings).toEqual([]);
  });
});
