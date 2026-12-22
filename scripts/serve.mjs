import { createServer } from "node:http";
import { readFile, realpath, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const mimeTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
]);

export function createAppServer({ root = process.cwd(), env = process.env } = {}) {
  const resolvedRoot = resolve(root);
  const runtimeConfig = JSON.stringify({
    VITE_SUPABASE_URL: env.VITE_SUPABASE_URL ?? "",
    VITE_SUPABASE_ANON_KEY: env.VITE_SUPABASE_ANON_KEY ?? "",
  }).replaceAll("<", "\\u003c");

  return createServer(async (request, response) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD" });
      response.end();
      return;
    }

    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    } catch {
      response.writeHead(400);
      response.end("Invalid request path.");
      return;
    }

    if (pathname === "/runtime-env.js") {
      response.writeHead(200, {
        "Cache-Control": "no-store",
        "Content-Type": "text/javascript; charset=utf-8",
      });
      response.end(request.method === "HEAD"
        ? undefined
        : `globalThis.__HUE_SIGMA_ENV__ = ${runtimeConfig};`);
      return;
    }

    const segments = pathname.split("/").filter(Boolean);
    if (segments.some((segment) => segment.startsWith("."))) {
      response.writeHead(404);
      response.end("Not found.");
      return;
    }

    const requestedPath = pathname === "/" ? "/index.html" : pathname;
    const filePath = resolve(resolvedRoot, `.${requestedPath}`);
    if (filePath !== resolvedRoot && !filePath.startsWith(`${resolvedRoot}${sep}`)) {
      response.writeHead(404);
      response.end("Not found.");
      return;
    }

    try {
      const actualPath = await realpath(filePath);
      if (actualPath !== resolvedRoot && !actualPath.startsWith(`${resolvedRoot}${sep}`)) {
        response.writeHead(404);
        response.end("Not found.");
        return;
      }
      if (!(await stat(actualPath)).isFile()) {
        response.writeHead(404);
        response.end("Not found.");
        return;
      }

      const content = await readFile(actualPath);
      response.writeHead(200, {
        "Content-Length": content.length,
        "Content-Type": mimeTypes.get(extname(actualPath)) ?? "application/octet-stream",
      });
      response.end(request.method === "HEAD" ? undefined : content);
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") {
        response.writeHead(404);
        response.end("Not found.");
        return;
      }
      response.writeHead(500);
      response.end("Unable to serve the requested file.");
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const port = Number(process.env.PORT ?? "4173");
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new RangeError("PORT must be a valid TCP port.");
  }
  const host = process.env.HOST ?? "127.0.0.1";
  const server = createAppServer();
  server.listen(port, host, () => {
    const address = server.address();
    console.log(`HUE-SIGMA OS listening at http://${host}:${address.port}`);
  });
}
