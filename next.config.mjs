import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const projectRoot = dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Pin the workspace root. Otherwise Next walks up the tree, finds stray
  // package-lock.json files above the project, and guesses the wrong root for
  // output-file tracing.
  outputFileTracingRoot: projectRoot,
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
  async redirects() {
    return [
      {
        // the home page used to live at /home (with / redirecting to it); keep
        // old links and bookmarks working. News posts stay at /home/<id>.
        source: '/home',
        destination: '/',
        permanent: true,
      },
      {
        // the records board lives at /records/<indoor|outdoor|club>/<men|women>;
        // temporary (307) so the default view can change without stale caches
        source: '/records',
        destination: '/records/indoor/men',
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
