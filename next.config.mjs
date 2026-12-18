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
