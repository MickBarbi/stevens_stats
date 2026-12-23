import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Built once at build time (needed for the static export, docs/STATIC_PLAN.md).
export const dynamic = "force-static";

// Crawlers that gather pages for AI training or AI answers. They read every
// page (and every page read counts against the Vercel plan's ISR reads,
// docs/TODO.md) but send no visitors, so the site asks them to stay out.
// Search engines (Google, Bing, DuckDuckGo...) are still welcome, and so are
// link previews in messages and social apps. The list is from the bots'
// own documentation; well-behaved ones obey it, and Vercel's Firewall can
// block the rest (see docs/TODO.md).
const AI_CRAWLERS = [
  "GPTBot", // OpenAI training
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot", // Anthropic
  "Claude-SearchBot",
  "Claude-User",
  "anthropic-ai",
  "Google-Extended", // Google's AI training (not Search)
  "Applebot-Extended", // Apple's AI training (not Siri/Spotlight search)
  "CCBot", // Common Crawl
  "PerplexityBot",
  "Perplexity-User",
  "Bytespider", // ByteDance
  "Amazonbot",
  "meta-externalagent", // Meta AI
  "FacebookBot",
  "cohere-ai",
  "cohere-training-data-crawler",
  "Diffbot",
  "Omgilibot",
  "Timpibot",
  "ImagesiftBot",
  "YouBot",
  "AI2Bot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: AI_CRAWLERS, disallow: "/" },
      { userAgent: "*", allow: "/", disallow: ["/offline"] },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
