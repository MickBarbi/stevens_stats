// Vercel Function: the Compare share card, /api/og/compare?a=<id>&b=<id>[&c=<id>]
// (docs/STATIC_PLAN.md ST-2.3). Bundled by scripts/build-functions.mjs.
//
// A matchup's card can't be built ahead of time (there are ~157k pairs), so
// it's drawn on request: the panels from the build's small athlete file, the
// drawing from lib/og/compareCard.tsx (the same as the site's other cards).
// Vercel's edge caches each card (its Cache-Control), so a link previewed
// many times is drawn about once a day.
import type { IncomingMessage, ServerResponse } from "node:http";
import data from "virtual:compare-card-data";
import { compareCard, comparePhotoSize, type CompareSide } from "@/lib/og/compareCard";
import { idParam } from "@/lib/compareMeta";
import { ogPhotoUrlFor } from "@/lib/og/photo";

// as the card asks (lib/og/compareCard.tsx), and as the old route sent
const CARD_CACHE = "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800";

async function side(id: number | null, photo: number): Promise<CompareSide | null> {
  const a = id == null ? undefined : data[String(id)];
  if (!a) return null;
  return {
    name: a.name,
    year: a.year,
    headline: a.headline,
    initials: a.initials,
    photo: await ogPhotoUrlFor(a.photo, photo * 2, photo * 2),
    sports: { track: a.track, xc: a.xc },
  };
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const q = new URL(req.url ?? "/", "http://localhost").searchParams;
    const ids = ["a", "b", "c"].map((k) => idParam(q.get(k)));
    // as on the site: a third slot asked for means the three-up layout
    const three = ids[2] != null;
    const photo = comparePhotoSize(three);
    const sides = (await Promise.all(ids.map((id) => side(id, photo)))).filter(
      (s): s is CompareSide => !!s
    );
    const card = compareCard(sides, three);
    const png = Buffer.from(await card.arrayBuffer());
    res.statusCode = card.status;
    card.headers.forEach((v, k) => res.setHeader(k, v));
    // @vercel/og adds its own year-long, immutable Cache-Control beside the
    // card's (next/og used to drop it): keep only the card's, so a matchup's
    // card can change when a new best does
    res.setHeader("Cache-Control", CARD_CACHE);
    res.end(png);
  } catch (e) {
    console.error("og-compare failed", req.url, e);
    res.statusCode = 500;
    res.end();
  }
}
