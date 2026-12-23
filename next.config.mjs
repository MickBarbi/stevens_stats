import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { todayInNewYork } from "./lib/recordsDefault.mjs";
import { siteRedirects } from "./lib/routes.mjs";

const projectRoot = dirname(fileURLToPath(import.meta.url));

// The day this build ran (New York). The Top 10 board's default view goes by
// it, in the /records redirect here and, through NEXT_PUBLIC_BUILD_DAY, in
// the navbar, footer and search (lib/recordsPath.ts).
// scripts/build.mjs sets BUILD_DAY so the routing table's /records redirect
// uses the same day.
const BUILD_DAY = process.env.BUILD_DAY || todayInNewYork();

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Pin the workspace root. Otherwise Next walks up the tree, finds stray
  // package-lock.json files above the project, and guesses the wrong root for
  // output-file tracing.
  outputFileTracingRoot: projectRoot,
  // The whole site is built as static files in out/ (docs/STATIC_PLAN.md):
  // Vercel serves them as files, so page views aren't ISR reads.
  output: "export",
  env: { NEXT_PUBLIC_BUILD_DAY: BUILD_DAY },
  images: {
    // Widths offered in a photo's srcset. Next's default runs to 3840, but no
    // photo here shows wider than ~300 CSS px (a roster card), so 1200 covers
    // a 3x phone screen; the longer list only added ~400 bytes of URLs per
    // photo to every page (77 photos on the roster).
    deviceSizes: [640, 750, 828, 1080, 1200],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        pathname: '/**', // Allows any image path
      },
    ],
  },
  // The redirects (lib/routes.mjs). A static export ignores Next's
  // redirects, so in production Vercel's routing table does them (written
  // at build, ST-3.3); here they're only for `next dev`.
  ...(process.env.NODE_ENV === "development"
    ? { redirects: async () => siteRedirects(BUILD_DAY) }
    : {}),
};

export default nextConfig;
