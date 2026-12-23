import { meetSeasons, seasonHref } from "./meet/seasons";
import { archiveDecades, clippings, decadeHref } from "@/lib/archives";
import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { allMeets, athletes, blogPosts, latestResultDate, performances, xcMeets } from "@/lib/data";
import { RECORDS_GENDERS, RECORDS_VIEWS, recordsHref } from "@/lib/recordsPath";

// Built once at build time (needed for the static export, docs/STATIC_PLAN.md).
export const dynamic = "force-static";

// Kept lean: crawlers fetch this file often, and Vercel bills reads by size.
// Only <loc> and <lastmod>: Google ignores <changefreq> and <priority>, and
// a date is all <lastmod> needs. Pages that change with the data say so by
// the newest result's date, not the build time, so a deploy that changes no
// results doesn't tell crawlers every page changed.
export default function sitemap(): MetadataRoute.Sitemap {
  // last time each athlete's page would have changed = their most recent mark
  const lastMark = new Map<number, string>();
  for (const p of performances) {
    const cur = lastMark.get(p.athlete_id);
    if (!cur || p.date > cur) lastMark.set(p.athlete_id, p.date);
  }
  const latest = latestResultDate() ?? undefined;

  const staticRoutes: MetadataRoute.Sitemap = [
    "/",
    "/roster",
    "/events",
    "/events/progression",
    "/meet",
    ...RECORDS_VIEWS.flatMap((v) => RECORDS_GENDERS.map((g) => recordsHref(v, g))),
    "/athlete",
    "/compare",
    "/history",
    "/history/archives",
  ].map((path) => ({ url: `${SITE_URL}${path}`, lastModified: latest }));

  const meetRoutes: MetadataRoute.Sitemap = [...allMeets(), ...xcMeets()].map((m) => ({
    url: `${SITE_URL}/meet/${m.slug}`,
    lastModified: m.date,
  }));

  const athleteRoutes: MetadataRoute.Sitemap = athletes.map((a) => ({
    url: `${SITE_URL}/athlete/${a.athlete_id}`,
    lastModified: lastMark.get(a.athlete_id) ?? latest,
  }));

  const postRoutes: MetadataRoute.Sitemap = blogPosts.map((p) => ({
    url: `${SITE_URL}/home/${p.post_id}`,
    lastModified: p.created_on.slice(0, 10),
  }));

  // Stute clippings: they don't change once transcribed
  const clipRoutes: MetadataRoute.Sitemap = clippings().map((c) => ({
    url: `${SITE_URL}/history/archives/${c.id}`,
  }));

  const meetSeasonRoutes: MetadataRoute.Sitemap = meetSeasons().map((s) => ({
    url: `${SITE_URL}${seasonHref(s.year)}`,
    lastModified: s.meets[0].date,
  }));

  const decadeRoutes: MetadataRoute.Sitemap = archiveDecades().map((d) => ({
    url: `${SITE_URL}${decadeHref(d.decade)}`,
  }));

  return [...staticRoutes, ...meetSeasonRoutes, ...decadeRoutes, ...meetRoutes, ...athleteRoutes, ...postRoutes, ...clipRoutes];
}
