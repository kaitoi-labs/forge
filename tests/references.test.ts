import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { packageHtmlApp } from "@kaitoi/forge-core";

async function fixture(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(path.join(os.tmpdir(), "forge-refs-"));
  for (const [name, contents] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await writeFile(path.join(root, name), contents, "utf8");
  }
  return root;
}

describe("local files referenced by a single HTML file", () => {
  it("copies files next to the HTML and keeps their paths", async () => {
    const root = await fixture({
      "app/index.html": '<html><head><link rel="stylesheet" href="css/app.css"></head><body><img src="img/a.png" srcset="img/a.png 1x, img/b.png 2x"><script src="./js/app.js?v=2"></script></body></html>',
      "app/css/app.css": "body{background:url('../img/bg.png')} /* url(missing-in-comment.png) */",
      "app/img/a.png": "a",
      "app/img/b.png": "b",
      "app/img/bg.png": "bg",
      "app/js/app.js": "console.log(1)"
    });
    const webDir = path.join(root, "www");

    const result = await packageHtmlApp({ input: path.join(root, "app", "index.html"), webDir });

    expect(result.warnings).toEqual([]);
    for (const file of ["css/app.css", "img/a.png", "img/b.png", "img/bg.png", "js/app.js"]) {
      expect(await readFile(path.join(webDir, file), "utf8"), file).toBeTruthy();
    }
    const html = await readFile(path.join(webDir, "index.html"), "utf8");
    expect(html).toContain('src="./js/app.js?v=2"');
    expect(html).toContain('srcset="img/a.png 1x, img/b.png 2x"');
  });

  it("bundles files outside the HTML's folder and rewrites their references", async () => {
    const root = await fixture({
      "docs/design/round.html": '<html><head></head><body><script src="../../sources/3d/model.js"></script></body></html>',
      "sources/3d/model.js": "import { part } from \"./parts/wing.js\";\nexport const model = part;",
      "sources/3d/parts/wing.js": "export const part = 1;",
      "shared/theme.css": "@import \"fonts.css\"; body{background:url(../shared/bg.png)}",
      "shared/fonts.css": "",
      "shared/bg.png": "bg"
    });
    await writeFile(path.join(root, "docs/design/round.html"), '<html><head><link rel="stylesheet" href="../../shared/theme.css"></head><body><script src="../../sources/3d/model.js"></script></body></html>', "utf8");
    const webDir = path.join(root, "www");

    const result = await packageHtmlApp({ input: path.join(root, "docs/design/round.html"), webDir });

    expect(result.warnings).toEqual([]);
    const html = await readFile(path.join(webDir, "index.html"), "utf8");
    expect(html).toContain('src="_forge_external/__/__/sources/3d/model.js"');
    expect(html).toContain('href="_forge_external/__/__/shared/theme.css"');
    expect(await readFile(path.join(webDir, "_forge_external/__/__/sources/3d/parts/wing.js"), "utf8")).toContain("part = 1");
    // Relative references between the copied files still resolve, so they stay as written.
    expect(await readFile(path.join(webDir, "_forge_external/__/__/shared/theme.css"), "utf8")).toBe("@import \"fonts.css\"; body{background:url(../shared/bg.png)}");
    expect(await readFile(path.join(webDir, "_forge_external/__/__/shared/bg.png"), "utf8")).toBe("bg");
  });

  it("warns about referenced files that don't exist", async () => {
    const root = await fixture({
      "docs/round-12.html": '<html><head></head><body><script src="../../../sources/3d/derived/cessna-exterior.js"></script></body></html>'
    });

    const result = await packageHtmlApp({ input: path.join(root, "docs/round-12.html"), webDir: path.join(root, "www") });

    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("round-12.html references ../../../sources/3d/derived/cessna-exterior.js");
  });

  it("ignores remote, data, fragment and templated URLs", async () => {
    const root = await fixture({
      "index.html": '<html><head><link rel="preconnect" href="https://fonts.gstatic.com"><link rel="icon" href="data:,"></head><body><a href="#top">x</a><use href="#icon"/><img src="//cdn.example.com/a.png"><script>const u = `${base}/x.js`; import("https://esm.sh/x");</script></body></html>'
    });

    const result = await packageHtmlApp({ input: path.join(root, "index.html"), webDir: path.join(root, "www") });

    expect(result.warnings).toEqual([]);
    expect(result.localFiles).toEqual([]);
  });

  it("copies only outside files when the input is a directory", async () => {
    const root = await fixture({
      "site/index.html": '<html><head><link rel="stylesheet" href="app.css"><link rel="stylesheet" href="../vendor/lib.css"></head><body></body></html>',
      "site/app.css": "body{}",
      "vendor/lib.css": "p{}"
    });
    const webDir = path.join(root, "www");

    await packageHtmlApp({ input: path.join(root, "site"), webDir });

    const html = await readFile(path.join(webDir, "index.html"), "utf8");
    expect(html).toContain('href="app.css"');
    expect(html).toContain('href="_forge_external/__/vendor/lib.css"');
    expect(await readFile(path.join(webDir, "_forge_external/__/vendor/lib.css"), "utf8")).toBe("p{}");
  });
});
