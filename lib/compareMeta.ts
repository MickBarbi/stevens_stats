// What a shared Compare link (/compare?a=<id>&b=<id>[&c=<id>]) says about
// itself: its title, the social title and description, and its share card.
//
// Pure: it takes a lookup from an id to the athlete's name and sports, so the
// page (lib/data) and the Compare share function (its own small data file,
// docs/STATIC_PLAN.md ST-2.x) give the same answer. Imports nothing heavy.
import { sportsOf } from "@/lib/sports";

export type CompareAthlete = { name: string; track: boolean; xc: boolean };
export type CompareLookup = (id: number) => CompareAthlete | null;

export type CompareMeta = {
  ids: number[]; // two or three
  title: string; // "A vs B" (the page title, before the site's template)
  social: string; // "A vs B — Stevens Track & Field"
  description: string;
  path: string; // the canonical /compare?a=..&b=..
  image: { url: string; width: number; height: number; alt: string };
};

/** A query value as an athlete id, or null. */
export const idParam = (v: string | null | undefined): number | null => {
  const n = Number(v);
  return v && Number.isInteger(n) && n > 0 ? n : null;
};

/** The matchup a Compare link names, or null when it doesn't name at least
 *  two athletes we know (the page then keeps its generic metadata). */
export function compareMeta(
  q: { a?: string | null; b?: string | null; c?: string | null },
  lookup: CompareLookup
): CompareMeta | null {
  const known = (id: number | null) => (id == null ? null : lookup(id));
  const aId = idParam(q.a);
  const bId = idParam(q.b);
  const a = known(aId);
  const b = known(bId);
  if (!a || !b) return null;

  // an optional third athlete joins the title and the share card
  const cId = idParam(q.c);
  const c = known(cId);
  const ids = [aId!, bId!, ...(c ? [cId!] : [])];
  const people = [a, b, ...(c ? [c] : [])];

  const title = people.map((p) => p.name).join(" vs ");
  // the sports these athletes have competed in, as the share card names them
  const sport = sportsOf(people.some((p) => p.track), people.some((p) => p.xc));
  const query = `a=${ids[0]}&b=${ids[1]}${ids[2] ? `&c=${ids[2]}` : ""}`;
  return {
    ids,
    title,
    social: `${title} — Stevens ${sport}`,
    description:
      `${title}: career bests, all-time team ranks and ` +
      `progression, event by event, for Stevens ${sport.replace(" · ", " and ").toLowerCase()}.`,
    path: `/compare?${query}`,
    image: {
      url: `/api/og/compare?${query}`,
      width: 1200,
      height: 630,
      alt: `${title} — head-to-head comparison card`,
    },
  };
}
