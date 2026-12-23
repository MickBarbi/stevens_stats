import { Suspense } from "react";
import type { Metadata } from "next";
import { athletePickerList, events, getAthlete, toPicker, xcAthlete, xcDistances, xcOnlyAthletes } from "@/lib/data";
import { xcDistanceName, xcEventId } from "@/lib/xc";
import { SITE_NAME, pageMetadata } from "@/lib/site";
import { athleteSports } from "@/lib/ogCard";
import { sportsOf } from "@/lib/ogParts";
import CompareClient from "./CompareClient";
import { profileName } from "@/lib/athlete";

const eventMeta: Record<number, { name: string; hib: boolean }> = {
  ...Object.fromEntries(
    events.map((e) => [e.event_id, { name: e.event_name, hib: e.higher_is_better }])
  ),
  // cross country distances under their stand-in ids (lib/xc.ts xcEventId)
  ...Object.fromEntries(
    xcDistances().map((d) => [xcEventId(d.distance), { name: `${xcDistanceName(d.distance)} XC`, hib: false }])
  ),
};

const DESCRIPTION =
  "Put two or three Stevens track & field and cross country athletes side by " +
  "side — head to head, career bests, all-time team ranks and progression " +
  "curves, event by event.";

const FALLBACK = pageMetadata({
  title: "Compare Athletes",
  ogTitle: "Compare Stevens Track & Field Athletes",
  path: "/compare",
  description: DESCRIPTION,
});

const idParam = (v: string | undefined): number | null => {
  const n = Number(v);
  return v && Number.isFinite(n) && n > 0 ? n : null;
};

const nameOf = (id: number | null): string | null => {
  if (id == null) return null;
  const a = getAthlete(id) ?? xcAthlete(id);
  return a ? profileName(a) : null;
};

// A share of a specific comparison (?a=<id>&b=<id>) gets its own title and a
// card built for that matchup — reading query params opts this route out of
// static rendering, which is the cost of the OG image actually matching what
// was shared. The bare /compare (no query) stays on the generic fallback.
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ a?: string; b?: string; c?: string }>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const aId = idParam(sp.a);
  const bId = idParam(sp.b);
  const aName = nameOf(aId);
  const bName = nameOf(bId);
  if (!aName || !bName) return FALLBACK;

  // an optional third athlete joins the title and the share card
  const cId = idParam(sp.c);
  const cName = nameOf(cId);
  const title = cName ? `${aName} vs ${bName} vs ${cName}` : `${aName} vs ${bName}`;
  // the sports these athletes have competed in, as the share card names them
  const runs = [aId, bId, cName ? cId : null].filter((x): x is number => x != null).map(athleteSports);
  const sport = sportsOf(runs.some((r) => r.track), runs.some((r) => r.xc));
  const social = `${title} — Stevens ${sport}`;
  const description =
    `${title}: career bests, all-time team ranks and ` +
    `progression, event by event, for Stevens ${sport.replace(" · ", " and ").toLowerCase()}.`;
  const path = `/compare?a=${aId}&b=${bId}${cName ? `&c=${cId}` : ""}`;
  const image = {
    url: `/api/og/compare?a=${aId}&b=${bId}${cName ? `&c=${cId}` : ""}`,
    width: 1200,
    height: 630,
    alt: `${title} — head-to-head comparison card`,
  };

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: social,
      description,
      url: path,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: social,
      description,
      images: [image],
    },
  };
}

export default function ComparePage() {
  return (
    <Suspense fallback={null}>
      <CompareClient athletes={[...athletePickerList(), ...xcOnlyAthletes().map(toPicker)]} eventMeta={eventMeta} />
    </Suspense>
  );
}
