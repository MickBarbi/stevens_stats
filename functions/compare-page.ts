// Vercel Function: a Compare link with athletes in it, /compare?a=<id>&b=<id>[&c=<id>]
// (docs/STATIC_PLAN.md ST-2.4). Bundled by scripts/build-functions.mjs; the
// routing table sends /compare here only when the query has `a`.
//
// The Compare page is built once, with generic metadata. Link previews
// (iMessage, Slack, Facebook...) read a page's HTML without running its
// scripts, so a shared matchup needs its own title and card in the HTML.
// This serves the built page with those tags' values swapped in: the same
// 19 tags, in the same order, as when the page was rendered per visit
// (lib/compareMeta.ts says what they are). Everything else is untouched; the
// page reads its athletes from the URL in the browser as before. Unknown ids,
// or a page that doesn't look as expected, get the built page unchanged.
import type { IncomingMessage, ServerResponse } from "node:http";
import html from "virtual:compare-html";
import data from "virtual:compare-card-data";
import { compareMeta, type CompareLookup } from "@/lib/compareMeta";
import { SITE_URL, TITLE_TEMPLATE } from "@/lib/site";

const lookup: CompareLookup = (id) => {
  const a = data[String(id)];
  return a ? { name: a.name, track: a.track, xc: a.xc } : null;
};

/** As React escapes attribute values and text. */
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const meta = (attr: "name" | "property", key: string) =>
  new RegExp(`(<meta ${attr}="${key}" content=")[^"]*(")`);

/** The page with this matchup's tags, or null if any tag isn't there exactly once. */
export function withMatchup(page: string, q: URLSearchParams): string | null {
  const m = compareMeta({ a: q.get("a"), b: q.get("b"), c: q.get("c") }, lookup);
  if (!m) return null;
  const abs = (path: string) => `${SITE_URL}${path}`;

  const end = page.indexOf("</head>");
  if (end < 0) return null;
  let head = page.slice(0, end);
  const swaps: [RegExp, string][] = [
    [/(<title>)[^<]*(<\/title>)/, TITLE_TEMPLATE.replace("%s", m.title)],
    [meta("name", "description"), m.description],
    [/(<link rel="canonical" href=")[^"]*(")/, abs(m.path)],
    [meta("property", "og:title"), m.social],
    [meta("property", "og:description"), m.description],
    [meta("property", "og:url"), abs(m.path)],
    [meta("property", "og:image"), abs(m.image.url)],
    [meta("property", "og:image:alt"), m.image.alt],
    [meta("name", "twitter:title"), m.social],
    [meta("name", "twitter:description"), m.description],
    [meta("name", "twitter:image"), abs(m.image.url)],
    [meta("name", "twitter:image:alt"), m.image.alt],
  ];
  for (const [re, value] of swaps) {
    const all = head.match(new RegExp(re.source, "g"));
    if (!all || all.length !== 1) return null;
    head = head.replace(re, (_, open: string, close: string) => `${open}${esc(value)}${close}`);
  }
  return head + page.slice(end);
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  let body = html;
  try {
    const q = new URL(req.url ?? "/", "http://localhost").searchParams;
    body = withMatchup(html, q) ?? html;
  } catch (e) {
    console.error("compare-page failed", req.url, e);
  }
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  // Vercel's edge keeps each matchup's page for a day (each deploy starts
  // fresh), so popular links rarely call the function
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800");
  res.end(req.method === "HEAD" ? undefined : body);
}
