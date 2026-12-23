// `npm start`: serves the built site (.vercel/output/) the way Vercel will,
// for checking a build locally: the routing table in config.json (redirects,
// the Compare rewrite, the 404 page), each file's URL and content type
// (overrides), and the two Compare functions. Not used in production.
// Usage: node scripts/serve.mjs [port]   (default 3000; or PORT)
import http from "node:http";
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT = join(ROOT, ".vercel", "output");
if (!existsSync(join(OUTPUT, "config.json"))) {
  console.error("serve: no .vercel/output; run npm run build first.");
  process.exit(1);
}
const STATIC = join(OUTPUT, "static");
const { routes, overrides } = JSON.parse(readFileSync(join(OUTPUT, "config.json"), "utf8"));

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".xml": "application/xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};

// URL path -> { file, type }: files at their own path, unless an override
// moves them (clean URLs); index.html at /
const byPath = new Map();
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else {
      const rel = relative(STATIC, p).split("\\").join("/");
      const o = overrides[rel] ?? {};
      const url = o.path != null ? `/${o.path}` : rel === "index.html" ? "/" : `/${rel}`;
      byPath.set(url, { file: p, type: o.contentType ?? TYPES[extname(rel)] ?? "application/octet-stream" });
    }
  }
};
walk(STATIC);

// URL path -> the function's handler, loaded on first use
const functions = new Map();
const findFuncs = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.name.endsWith(".func")) {
      const url = "/" + relative(join(OUTPUT, "functions"), p).split("\\").join("/").replace(/\.func$/, "");
      const cfg = JSON.parse(readFileSync(join(p, ".vc-config.json"), "utf8"));
      functions.set(url, async () => (await import(pathToFileURL(join(p, cfg.handler)).href)).default);
    } else if (e.isDirectory()) findFuncs(p);
  }
};
if (existsSync(join(OUTPUT, "functions"))) findFuncs(join(OUTPUT, "functions"));

const sub = (s, m) => s.replace(/\$(\d+)/g, (_, i) => m[Number(i)] ?? "");

/** Serve a file or function at `path`; false if there's neither. */
async function serve(req, res, path, query, status, headers) {
  const fn = functions.get(path);
  if (fn) {
    for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
    req.url = path + query;
    await (await fn())(req, res);
    return true;
  }
  let hit = byPath.get(path);
  if (!hit) {
    try {
      hit = byPath.get(decodeURIComponent(path));
    } catch {
      /* a malformed escape: no file */
    }
  }
  if (!hit || !statSync(hit.file).isFile()) return false;
  res.writeHead(status, { ...headers, "Content-Type": hit.type, "Content-Length": statSync(hit.file).size });
  if (req.method === "HEAD") res.end();
  else createReadStream(hit.file).pipe(res);
  return true;
}

async function handle(req, res) {
  const url = new URL(req.url, "http://localhost");
  const query = url.search;
  let path = url.pathname;
  const headers = {};
  for (const r of routes) {
    if (r.handle === "filesystem") {
      if (await serve(req, res, path, query, 200, headers)) return;
      continue;
    }
    const m = path.match(new RegExp(r.src));
    if (!m) continue;
    if (r.has && !r.has.every((h) => h.type === "query" && url.searchParams.has(h.key))) continue;
    if (r.headers?.Location) {
      res.writeHead(r.status ?? 307, { Location: sub(r.headers.Location, m) });
      return res.end();
    }
    if (r.headers) Object.assign(headers, r.headers);
    if (r.continue) continue;
    if (r.dest) {
      path = sub(r.dest, m);
      if (await serve(req, res, path, query, r.status ?? 200, headers)) return;
    }
    break;
  }
  res.writeHead(404, { "Content-Type": "text/plain" }).end("not found");
}

const port = Number(process.argv[2] ?? process.env.PORT ?? 3000);
http
  .createServer((req, res) =>
    handle(req, res).catch((e) => {
      console.error(e);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    })
  )
  .listen(port, () =>
    console.log(`serve: http://localhost:${port}  (${byPath.size} files, ${functions.size} functions)`)
  );
