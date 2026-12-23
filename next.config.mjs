import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { todayInNewYork } from "./lib/recordsDefault.mjs";
import { siteRedirects } from "./lib/routes.mjs";

const projectRoot = dirname(fileURLToPath(import.meta.url));

// The day this build ran (New York). The Top 10 board's default view goes by
// it, in the /records redirect here and, through NEXT_PUBLIC_BUILD_DAY, in
// the navbar, footer and search (lib/recordsPath.ts).
const BUILD_DAY = todayInNewYork();

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Pin the workspace root. Otherwise Next walks up the tree, finds stray
  // package-lock.json files above the project, and guesses the wrong root for
  // output-file tracing.
  outputFileTracingRoot: projectRoot,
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
  // lib/routes.mjs, shared with the static build's routing table
  async redirects() {
    return siteRedirects(BUILD_DAY);
  },
};

export default nextConfig;
