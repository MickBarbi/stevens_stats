// RSS 2.0 for the feeds in lib/feeds.ts (not served for now; see there).
// Server-only: meant to be built into files at build time like the *.json routes.

import { SITE_NAME, SITE_URL } from "./site";
import { formatMark, improvementLabel, markKind } from "./format";

export type RssItem = {
  title: string;
  link: string; // absolute
  guid: string; // stable across rebuilds, so a reader never shows an item twice
  date: string; // YYYY-MM-DD
  html: string; // the item body
};

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** For text inside an item's HTML body. */
export const h = esc;

// No time of day in the data: stamp results at 6 pm Eastern on the meet day.
const pubDate = (iso: string) => new Date(`${iso}T23:00:00Z`).toUTCString();

export const abs = (path: string) => `${SITE_URL}${path}`;

/** A mark with its unit, as a fan reads it: "1:52.34", "14.19 m", "3921 pts". */
export const markText = (mark: number, eventId: number) => {
  const kind = markKind(eventId);
  const m = formatMark(mark, kind);
  return kind === "distance" ? `${m} m` : kind === "points" ? `${m} pts` : m;
};

export const deltaText = (d: number, eventId: number) => improvementLabel(d, markKind(eventId));

export function rss({
  title,
  description,
  path,
  items,
}: {
  title: string;
  description: string;
  path: string; // the feed's own path, e.g. "/feed.xml"
  items: RssItem[];
}): Response {
  const sorted = [...items].sort((a, b) => b.date.localeCompare(a.date));
  const built = sorted[0]?.date;
  const xml = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">`,
    `<channel>`,
    `<title>${esc(title)}</title>`,
    `<link>${SITE_URL}/</link>`,
    `<description>${esc(description)}</description>`,
    `<language>en-us</language>`,
    `<generator>${esc(SITE_NAME)}</generator>`,
    `<atom:link href="${esc(abs(path))}" rel="self" type="application/rss+xml"/>`,
    ...(built ? [`<lastBuildDate>${pubDate(built)}</lastBuildDate>`] : []),
    `<ttl>720</ttl>`, // the site rebuilds a few times a week; twice a day is plenty
    ...sorted.map((i) =>
      [
        `<item>`,
        `<title>${esc(i.title)}</title>`,
        `<link>${esc(i.link)}</link>`,
        `<guid isPermaLink="false">${esc(i.guid)}</guid>`,
        `<pubDate>${pubDate(i.date)}</pubDate>`,
        `<description>${esc(i.html)}</description>`,
        `</item>`,
      ].join("")
    ),
    `</channel>`,
    `</rss>`,
  ].join("\n");
  return new Response(xml + "\n", {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
}
