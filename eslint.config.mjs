import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  {
    // links go through components/ui/Link (no automatic prefetch: each
    // prefetch is a billed ISR read on Vercel); only the site nav opts in
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "next/link",
              message: 'Use "@/components/ui/Link" (no automatic prefetch).',
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      "components/ui/Link.tsx",
      "components/Navbar.tsx",
      "components/BottomTabs.tsx",
      "components/Footer.tsx",
    ],
    rules: { "no-restricted-imports": "off" },
  },
  {
    ignores: [".next/**", "out/**", "build/**", ".vercel/**", "node_modules/**", "next-env.d.ts", "scraper/**"],
  },
];

export default config;
