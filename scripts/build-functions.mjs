// Bundles the Compare share functions (functions/*.ts) for Vercel, after
// `next build` has written out/ (docs/STATIC_PLAN.md ST-2.5).
//
// Each function becomes one folder in build/functions/<name>/: index.mjs (the
// function and everything it imports), plus, for the card, Next's copy of
// the image library beside it. scripts/vercel-output.mjs then places them in
// Vercel's Build Output.
//
// What the bundle swaps in, since a function has no Next and no repo:
// - virtual:compare-card-data -> out/compare-card-data.json (ST-2.1)
// - virtual:compare-html      -> out/compare.html, the built Compare page
// - lib/og/logo.ts            -> the logo inlined as a data URL
// - next/og                   -> Next's compiled @vercel/og, left external and
//   copied beside the bundle: it loads resvg.wasm and its font from its own
//   folder (import.meta.url), so it can't be bundled into index.mjs.
// - NEXT_PUBLIC_* env values   -> inlined, as Next does for the site.
import { build } from "esbuild";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "out");
const DEST = join(ROOT, "build", "functions");

export const FUNCTIONS = {
  "og-compare": { entry: "functions/og-compare.ts", og: true },
  "compare-page": { entry: "functions/compare-page.ts", og: false },
};

// Next's own copy of @vercel/og (what `next/og` uses)
const OG_DIR = join(
  dirname(createRequire(import.meta.url).resolve("next/package.json")),
  "dist/compiled/@vercel/og"
);
const OG_FILES = ["index.node.js", "package.json", "resvg.wasm", "Geist-Regular.ttf", "LICENSE"];

for (const f of ["compare-card-data.json", "compare.html"]) {
  if (!existsSync(join(OUT, f))) {
    console.error(`build-functions: out/${f} is missing; run \`next build\` first.`);
    process.exit(1);
  }
}
if (!process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME) {
  console.warn("build-functions: NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME isn't set; Compare cards will show initials.");
}

const logo = `data:image/jpeg;base64,${readFileSync(join(ROOT, "public/Designer.jpeg")).toString("base64")}`;

/** @type {import("esbuild").Plugin} */
const swaps = {
  name: "stevens-stats-swaps",
  setup(b) {
    b.onResolve({ filter: /^virtual:compare-card-data$/ }, () => ({ path: join(OUT, "compare-card-data.json") }));
    b.onResolve({ filter: /^virtual:compare-html$/ }, () => ({ path: join(OUT, "compare.html") }));
    b.onResolve({ filter: /^next\/og$/ }, () => ({ path: "./og/index.node.js", external: true }));
    b.onLoad({ filter: /[\\/]lib[\\/]og[\\/]logo\.ts$/ }, () => ({
      contents: `export const LOGO = ${JSON.stringify(logo)};`,
      loader: "ts",
    }));
  },
};

const env = (k) => JSON.stringify(process.env[k] ?? "");
rmSync(DEST, { recursive: true, force: true });
for (const [name, { entry, og }] of Object.entries(FUNCTIONS)) {
  const dir = join(DEST, name);
  mkdirSync(dir, { recursive: true });
  const result = await build({
    entryPoints: [join(ROOT, entry)],
    outfile: join(dir, "index.mjs"),
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node22",
    jsx: "automatic",
    loader: { ".html": "text" },
    tsconfig: join(ROOT, "tsconfig.json"),
    plugins: [swaps],
    define: {
      "process.env.NODE_ENV": '"production"',
      "process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME": env("NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME"),
      ...(process.env.NEXT_PUBLIC_SITE_URL
        ? { "process.env.NEXT_PUBLIC_SITE_URL": env("NEXT_PUBLIC_SITE_URL") }
        : { "process.env.NEXT_PUBLIC_SITE_URL": "undefined" }),
    },
    // React and friends use require(); give the ESM bundle one
    banner: { js: 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' },
    legalComments: "none",
    minify: true,
    metafile: true,
    logLevel: "warning",
  });
  if (og) {
    mkdirSync(join(dir, "og"), { recursive: true });
    for (const f of OG_FILES) copyFileSync(join(OG_DIR, f), join(dir, "og", f));
  }
  const bytes = Object.values(result.metafile.outputs).reduce((s, o) => s + o.bytes, 0);
  console.log(`build-functions: ${name} ${(bytes / 1024).toFixed(0)} KB${og ? " + og/" : ""}`);
}
