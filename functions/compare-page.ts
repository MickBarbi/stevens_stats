// Vercel Function: a Compare link with athletes in it, /compare?a=<id>&b=<id>[&c=<id>]
// (docs/STATIC_PLAN.md ST-2.4). Bundled by scripts/build-functions.mjs; the
// routing table sends /compare here only when the query has `a`.
//
// The Compare page is built once, with generic metadata. Link previews
// (iMessage, Slack, Facebook...) read a page's HTML without running its
// scripts, so a shared matchup needs its own title and card in the HTML.
// This serves the built page with those tags' values swapped in: the same
// 19 tags, in the same order, as when the page was rendered per visit
// (lib/compareMeta.ts says what they are), in the head and in the page data
// React renders the head from. Everything else is untouched; the page reads
// its athletes from the URL in the browser as before. Unknown ids, or a page
// that doesn't look as expected, get the built page unchanged.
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

/** As Next escapes the page data it writes into a <script> (htmlEscapeJsonString). */
const escScript = (s: string) =>
  s
    .replace(/&/g, "\\u0026")
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

/** One tag to change: the <title>, or the tag whose `attr` is `key`, by its `prop`. */
type Swap = { attr: "title" | "name" | "property" | "rel"; key?: string; prop?: "content" | "href"; value: string };

const headPattern = ({ attr, key, prop }: Swap): RegExp =>
  attr === "title"
    ? /(<title>)[^<]*(<\/title>)/
    : attr === "rel"
      ? new RegExp(`(<link rel="${key}" href=")[^"]*(")`)
      : new RegExp(`(<meta ${attr}="${key}" ${prop}=")[^"]*(")`);

/** The <head>: each tag's value, swapped. Null if a tag isn't there exactly once. */
function swapHead(head: string, swaps: Swap[]): string | null {
  for (const s of swaps) {
    const re = headPattern(s);
    if (head.match(new RegExp(re.source, "g"))?.length !== 1) return null;
    head = head.replace(re, (_, open: string, close: string) => `${open}${esc(s.value)}${close}`);
  }
  return head;
}

// The page data: Next writes the page's React tree into <script> tags as
// self.__next_f.push([1,"<rows>"]). One row (`<id>:[...]`) is the metadata,
// the same tags as the head, as JSON: ["$","meta","1",{"name":..,"content":..}].
// When the page loads, React renders that row into the head; if it still held
// the generic values, the tab title would go back to "Compare Athletes" and the
// generic tags would sit beside the matchup's. So it gets the same swaps.
const PUSH = /<script>self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)<\/script>/g;
const META_ROW = /^([0-9a-f]+):(\[\["\$","title",.*)$/;

type El = [string, string, string, Record<string, unknown>];

/** The page data with the metadata row's values swapped. Null unless there's
 *  exactly one metadata row, holding each tag exactly once. */
function swapPageData(body: string, swaps: Swap[]): string | null {
  let rows = 0;
  let ok = true;
  const out = body.replace(PUSH, (whole, encoded: string) => {
    const text: string = JSON.parse(`"${encoded}"`);
    const lines = text.split("\n");
    const at = lines.findIndex((l) => META_ROW.test(l));
    if (at < 0) return whole;
    rows++;
    const [, id, json] = lines[at].match(META_ROW)!;
    const els = JSON.parse(json) as El[];
    for (const s of swaps) {
      const hits = els.filter(([, type, , props]) =>
        s.attr === "title" ? type === "title" : props[s.attr] === s.key
      );
      if (hits.length !== 1) ok = false;
      else if (s.attr === "title") hits[0][3].children = s.value;
      else hits[0][3][s.prop!] = s.value;
    }
    lines[at] = `${id}:${JSON.stringify(els)}`;
    return `<script>self.__next_f.push([1,${escScript(JSON.stringify(lines.join("\n")))}])</script>`;
  });
  return ok && rows === 1 ? out : null;
}

/** The page with this matchup's tags, or null (serve it unchanged) if anything
 *  isn't where it's expected. */
export function withMatchup(page: string, q: URLSearchParams): string | null {
  const m = compareMeta({ a: q.get("a"), b: q.get("b"), c: q.get("c") }, lookup);
  if (!m) return null;
  const abs = (path: string) => `${SITE_URL}${path}`;
  const swaps: Swap[] = [
    { attr: "title", value: TITLE_TEMPLATE.replace("%s", m.title) },
    { attr: "name", key: "description", prop: "content", value: m.description },
    { attr: "rel", key: "canonical", prop: "href", value: abs(m.path) },
    { attr: "property", key: "og:title", prop: "content", value: m.social },
    { attr: "property", key: "og:description", prop: "content", value: m.description },
    { attr: "property", key: "og:url", prop: "content", value: abs(m.path) },
    { attr: "property", key: "og:image", prop: "content", value: abs(m.image.url) },
    { attr: "property", key: "og:image:alt", prop: "content", value: m.image.alt },
    { attr: "name", key: "twitter:title", prop: "content", value: m.social },
    { attr: "name", key: "twitter:description", prop: "content", value: m.description },
    { attr: "name", key: "twitter:image", prop: "content", value: abs(m.image.url) },
    { attr: "name", key: "twitter:image:alt", prop: "content", value: m.image.alt },
  ];

  const end = page.indexOf("</head>");
  if (end < 0) return null;
  const head = swapHead(page.slice(0, end), swaps);
  const body = swapPageData(page.slice(end), swaps);
  return head && body ? head + body : null;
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
