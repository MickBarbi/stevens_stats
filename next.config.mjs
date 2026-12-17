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
        source: '/',
        destination: '/home',
        permanent: true, // Use a 301 status code for SEO-friendly permanent redirection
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
