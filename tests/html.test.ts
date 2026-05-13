import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { inlineEmojiImages, packageHtmlApp, rewriteHtmlForCapacitor } from "@kaitoi/forge-core";

describe("html packaging", () => {
  it("injects packaging metadata without inline script", () => {
    const html = rewriteHtmlForCapacitor("<html><head><title>x</title></head><body style=\"padding: 12px\"></body></html>");
    expect(html).toContain("forge-packaged");
    expect(html).toContain("viewport-fit=cover");
    expect(html).toContain("env(safe-area-inset-top)");
    expect(html).toContain("Apple Color Emoji");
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

    expect(html).toContain("id=\"forge-startup-splash\"");
    expect(html).toContain("forge-splash.png");
    expect(html).toContain("forge-startup-splash-hide");
  });

  it("replaces emoji with accurate local image fallbacks without touching scripts", async () => {
    const html = await inlineEmojiImages(rewriteHtmlForCapacitor('<html><head></head><body><span class="icon">✈️</span><script>const icon = "✈️";</script></body></html>'));
    expect(html).toContain("data:image/png;base64");
    expect(html).toContain("class=\"forge-emoji\"");
    expect(html).toContain("<script>const icon = \"✈️\";</script>");
  });

  it("packages a single html file as www/index.html", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "forge-test-"));
    const input = path.join(dir, "app.html");
    const webDir = path.join(dir, "www");
    await writeFile(input, "<html><head></head><body>Hello</body></html>", "utf8");

    await packageHtmlApp({ input, webDir });

    const output = await readFile(path.join(webDir, "index.html"), "utf8");
    expect(output).toContain("Hello");
    expect(output).toContain("forge-packaged");
  });
});
