import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HOST = "127.0.0.1";
const PORT = Number(process.env.PORT || 4173);
const ROOT = path.resolve(fileURLToPath(new URL("../", import.meta.url)));
const MIME_TYPES = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
]);

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new RangeError("PORT must be an integer between 1 and 65535.");
}

const server = createServer(async (request, response) => {
  let pathname;

  try {
    pathname = decodeURIComponent(new URL(request.url || "/", `http://${HOST}`).pathname);
  } catch (error) {
    response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Bad request");
    return;
  }

  const filePath = path.resolve(ROOT, `.${pathname}`);
  if (filePath !== ROOT && !filePath.startsWith(`${ROOT}${path.sep}`)) {
    response.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Forbidden");
    return;
  }

  const requestedPath = pathname.endsWith("/") ? path.join(filePath, "index.html") : filePath;

  try {
    const contents = await readFile(requestedPath);
    const contentType = MIME_TYPES.get(path.extname(requestedPath)) || "application/octet-stream";
    response.writeHead(200, {
      "Content-Length": contents.length,
      "Content-Type": contentType,
      "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff",
    });
    response.end(contents);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EISDIR") {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Not found");
      return;
    }

    console.error(`Unable to serve ${requestedPath}:`, error);
    response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Internal server error");
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Farm Tactician running at http://${HOST}:${PORT}`);
});

server.on("error", (error) => {
  console.error("Development server failed:", error);
  process.exitCode = 1;
});
