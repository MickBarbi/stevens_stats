// Arranges the build as Vercel's Build Output (v3) in .vercel/output/, which
// Vercel deploys as is (vercel.json: framework null). docs/STATIC_PLAN.md
// ST-3.1 to ST-3.4.
//
//   static/     out/, the site's files, served from Vercel's CDN
//   functions/  the two Compare functions (build/functions/)
//   config.json the routing table, plus "overrides": the URL and content
//               type of files whose name doesn't give them
//
// The routing table, in order:
//   1. /_next/static/* (hashed names) cached for a year;
//   2. a trailing slash redirects to the URL without it, as Next did;
//   3. the site's redirects (lib/routes.mjs: /home, /records by build day);
//   4. /compare with athletes in the query -> the Compare page function;
//   5. files (and the functions, at their own paths);
//   6. anything else -> the 404 page, with status 404.
// scripts/serve.mjs follows this same table locally.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { siteRedirects } from "../lib/routes.mjs";
import { todayInNewYork } from "../lib/recordsDefault.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "out");
const FUNCS = join(ROOT, "build", "functions");
const DEST = join(ROOT, ".vercel", "output");
const BUILD_DAY = process.env.BUILD_DAY || todayInNewYork();

/** The functions: build/functions/<name> -> the URL path Vercel serves it at. */
const FUNCTION_PATHS = {
  "og-compare": "api/og/compare", // the old route's URL, so shared cards keep working
  "compare-page": "api/compare-page", // reached through the /compare rewrite
};

/** Built files the site doesn't serve. */
const PRIVATE = ["compare-card-data.json"]; // the functions' copy is bundled in

for (const p of [OUT, ...Object.keys(FUNCTION_PATHS).map((n) => join(FUNCS, n, "index.mjs"))]) {
  if (!existsSync(p)) {
    console.error(`vercel-output: ${relative(ROOT, p)} is missing; run npm run build.`);
    process.exit(1);
  }
}

rmSync(DEST, { recursive: true, force: true });
const STATIC = join(DEST, "static");
cpSync(OUT, STATIC, { recursive: true });
for (const f of PRIVATE) rmSync(join(STATIC, f), { force: true });

// ---- overrides -----------------------------------------------------------
const files = [];
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else files.push(relative(STATIC, p).split("\\").join("/"));
  }
};
walk(STATIC);

const overrides = {};
for (const f of files) {
  const name = f.split("/").pop();
  if (f.endsWith(".html") && f !== "index.html") {
    // clean URLs: athlete/8919557.html is served at /athlete/8919557
    overrides[f] = { path: f.slice(0, -".html".length), contentType: "text/html; charset=utf-8" };
  } else if (name === "opengraph-image") {
    overrides[f] = { contentType: "image/png" }; // share images have no extension
  } else if (f.startsWith("compare-data/")) {
    overrides[f] = { contentType: "application/json" };
  } else if (f === "schedule.ics") {
    overrides[f] = { contentType: "text/calendar; charset=utf-8" };
  } else if (f === "manifest.webmanifest") {
    overrides[f] = { contentType: "application/manifest+json" };
  }
}

// ---- routes --------------------------------------------------------------
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const routes = [
  {
    src: "^/_next/static/(.*)$",
    headers: { "Cache-Control": "public, max-age=31536000, immutable" },
    continue: true,
  },
  { src: "^/(.+)/$", headers: { Location: "/$1" }, status: 308 },
  ...siteRedirects(BUILD_DAY).map((r) => ({
    src: `^${esc(r.source)}$`,
    headers: { Location: r.destination },
    status: r.permanent ? 308 : 307,
  })),
  {
    src: "^/compare$",
    has: [{ type: "query", key: "a" }],
    dest: `/${FUNCTION_PATHS["compare-page"]}`,
  },
  { handle: "filesystem" },
  { src: "^/.*$", dest: "/404", status: 404 },
];

writeFileSync(join(DEST, "config.json"), JSON.stringify({ version: 3, routes, overrides }, null, 2));

// ---- functions -----------------------------------------------------------
for (const [name, path] of Object.entries(FUNCTION_PATHS)) {
  const dir = join(DEST, "functions", `${path}.func`);
  mkdirSync(dirname(dir), { recursive: true });
  cpSync(join(FUNCS, name), dir, { recursive: true });
  writeFileSync(
    join(dir, ".vc-config.json"),
    JSON.stringify(
      {
        runtime: "nodejs24.x",
        handler: "index.mjs",
        launcherType: "Nodejs",
        shouldAddHelpers: false,
        supportsResponseStreaming: false,
      },
      null,
      2
    )
  );
}

const count = (t) => Object.values(overrides).filter((o) => t(o)).length;
console.log(
  `vercel-output: ${files.length} files (${count((o) => o.path)} clean URLs, ` +
    `${count((o) => o.contentType === "image/png")} share images), ` +
    `${routes.length} routes, ${Object.keys(FUNCTION_PATHS).length} functions; /records -> ${
      siteRedirects(BUILD_DAY)[1].destination
    }`
);
