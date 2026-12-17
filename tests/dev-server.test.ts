import { mkdtemp, writeFile } from "node:fs/promises";
import { request } from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { reloadEndpoint, startDevServer, type DevServer } from "@kaitoi/forge-core";

let server: DevServer | undefined;
afterEach(async () => {
  await server?.close();
  server = undefined;
});

async function serve(files: Record<string, string>): Promise<DevServer> {
  const root = await mkdtemp(path.join(os.tmpdir(), "forge-dev-"));
  for (const [name, contents] of Object.entries(files)) await writeFile(path.join(root, name), contents, "utf8");
  server = await startDevServer({ root, host: "127.0.0.1", port: 0 });
  return server;
}

function get(port: number, urlPath: string): Promise<{ status: number; type: string; body: string }> {
  return new Promise((resolve, reject) => {
    request({ host: "127.0.0.1", port, path: urlPath }, (response) => {
      let body = "";
      response.on("data", (chunk) => { body += chunk; });
      response.on("end", () => resolve({ status: response.statusCode ?? 0, type: String(response.headers["content-type"]), body }));
    }).on("error", reject).end();
  });
}

describe("dev server", () => {
  it("serves the app with a reload client and other files as they are", async () => {
    const { port } = await serve({ "index.html": "<html><body>Hi</body></html>", "app.css": "body{}" });

    const page = await get(port, "/");
    expect(page.status).toBe(200);
    expect(page.body).toContain(`new EventSource("${reloadEndpoint}")`);
    expect(page.body.indexOf("EventSource")).toBeLessThan(page.body.indexOf("</body>"));

    const css = await get(port, "/app.css");
    expect(css.type).toContain("text/css");
    expect(css.body).toBe("body{}");
  });

  it("refuses paths outside the web directory", async () => {
    const { port } = await serve({ "index.html": "" });
    // The URL parser already resolves "..", including %2e%2e, so those stay inside the root.
    expect((await get(port, "/../../etc/passwd")).status).toBe(404);
    // Encoded slashes survive URL parsing and only become ".." after decoding.
    expect((await get(port, "/..%2f..%2f..%2fetc%2fpasswd")).status).toBe(403);
  });

  it("tells connected pages to reload", async () => {
    const dev = await serve({ "index.html": "" });
    const received = new Promise<string>((resolve, reject) => {
      request({ host: "127.0.0.1", port: dev.port, path: reloadEndpoint }, (response) => {
        let text = "";
        response.on("data", (chunk) => {
          text += chunk;
          if (text.includes(": connected")) dev.reload();
          if (text.includes("event: reload")) {
            resolve(text);
            response.destroy();
          }
        });
      }).on("error", reject).end();
    });

    expect(await received).toContain("event: reload");
  });
});
