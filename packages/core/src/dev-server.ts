import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createServer, type ServerResponse } from "node:http";
import path from "node:path";
import { ForgeError } from "@kaitoi/forge-shared";

// Serves the packaged www directory for `forge dev`, so Capacitor's live reload has a URL to
// load. HTML responses get a small script that reloads the page when Forge repackages.

export interface DevServer {
  port: number;
  reload(): void;
  close(): Promise<void>;
}

export const reloadEndpoint = "/__forge/reload";

const reloadClient = `<script>new EventSource(${JSON.stringify(reloadEndpoint)}).addEventListener("reload", () => location.reload());</script>`;

const contentTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml"
};

export async function startDevServer(options: { root: string; host: string; port: number }): Promise<DevServer> {
  const root = path.resolve(options.root);
  const clients = new Set<ServerResponse>();

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (url.pathname === reloadEndpoint) {
      response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
      response.write(": connected\n\n");
      clients.add(response);
      request.on("close", () => clients.delete(response));
      return;
    }

    let pathname: string;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return sendStatus(response, 400);
    }
    let file = path.resolve(root, `.${pathname}`);
    if (file !== root && !file.startsWith(`${root}${path.sep}`)) return sendStatus(response, 403);

    const info = await stat(file).catch(() => undefined);
    if (info?.isDirectory()) file = path.join(file, "index.html");
    else if (!info) return sendStatus(response, 404);

    const contentType = contentTypes[path.extname(file).toLowerCase()] ?? "application/octet-stream";
    const headers = { "Content-Type": contentType, "Cache-Control": "no-store" };
    if (contentType.startsWith("text/html")) {
      const html = await readFile(file, "utf8").catch(() => undefined);
      if (html === undefined) return sendStatus(response, 404);
      response.writeHead(200, headers);
      response.end(injectReloadClient(html));
      return;
    }

    const stream = createReadStream(file);
    stream.on("error", () => sendStatus(response, 404));
    stream.once("open", () => response.writeHead(200, headers));
    stream.pipe(response);
  });

  const port = await listen(server, options.host, options.port);
  return {
    port,
    reload() {
      for (const client of clients) client.write("event: reload\ndata: {}\n\n");
    },
    close() {
      for (const client of clients) client.end();
      return new Promise((resolve) => server.close(() => resolve()));
    }
  };
}

export function injectReloadClient(html: string): string {
  const index = html.toLowerCase().lastIndexOf("</body>");
  return index === -1 ? `${html}${reloadClient}` : `${html.slice(0, index)}${reloadClient}${html.slice(index)}`;
}

function sendStatus(response: ServerResponse, status: number): void {
  if (response.headersSent) {
    response.end();
    return;
  }
  response.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  response.end(`${status}\n`);
}

/** Listens on the requested port, moving up to the next free one if it's taken. */
async function listen(server: ReturnType<typeof createServer>, host: string, port: number): Promise<number> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = port === 0 ? 0 : port + attempt;
    try {
      await new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(candidate, host, () => {
          server.off("error", reject);
          resolve();
        });
      });
      const address = server.address();
      return typeof address === "object" && address ? address.port : candidate;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EADDRINUSE" || port === 0) throw error;
    }
  }
  throw new ForgeError(`No free port found from ${port} to ${port + 19}.`, { code: "NO_FREE_PORT", suggestion: "Pass a different --port." });
}
