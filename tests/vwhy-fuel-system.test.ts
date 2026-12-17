import { existsSync } from "node:fs";
import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { packageHtmlApp } from "@kaitoi/forge-core";

// A real design page, laid out as in its own repo (see tests/fixtures/vwhy-fuel-system/forge.config.ts).
// The folder is gitignored, so this suite only runs where it has been copied in.
const fixtureDir = fileURLToPath(new URL("./fixtures/vwhy-fuel-system/", import.meta.url));
const input = path.join(fixtureDir, "Vwhy", "docs", "design", "round-12.html");
const model = path.join(fixtureDir, "sources", "3d", "derived", "cessna-exterior.js");
const bundledModel = "_forge_external/__/__/__/sources/3d/derived/cessna-exterior.js";

async function packageFuelSystemPage(): Promise<{ html: string; webDir: string; warnings: string[]; localFiles: string[] }> {
  const webDir = await mkdtemp(path.join(os.tmpdir(), "forge-vwhy-fuel-system-"));
  const result = await packageHtmlApp({ input, webDir });
  return { ...result, webDir, html: await readFile(path.join(webDir, "index.html"), "utf8") };
}

describe.skipIf(!existsSync(input))("Vwhy fuel system design page", () => {
  it("bundles the 3D model that lives outside the page's folder", async () => {
    const { html, webDir, warnings, localFiles } = await packageFuelSystemPage();

    expect(warnings).toEqual([]);
    expect(localFiles).toEqual([model]);
    expect(html).toContain(`<script src="${bundledModel}"></script>`);
    expect(await readFile(path.join(webDir, bundledModel))).toEqual(await readFile(model));
  });

  it("leaves the page's own safe-area layout, viewport and background alone", async () => {
    const { html } = await packageFuelSystemPage();
    const original = await readFile(input, "utf8");
    const shell = /<style id="forge-mobile-shell">([\s\S]*?)<\/style>/.exec(html)?.[1];
    const viewport = /<meta name="viewport"[^>]*>/.exec(original)?.[0];

    expect(shell).toBeDefined();
    expect(shell).not.toMatch(/safe-area-inset|html \{ background/);
    expect(viewport).toBeDefined();
    expect(html).toContain(viewport);
  });
});
