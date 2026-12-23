import { Suspense } from "react";
import type { Metadata } from "next";
import { athletePickerList, events, getAthlete, toPicker, xcAthlete, xcDistances, xcOnlyAthletes } from "@/lib/data";
import { xcDistanceName, xcEventId } from "@/lib/xc";
import { SITE_NAME, pageMetadata } from "@/lib/site";
import { athleteSports } from "@/lib/ogCard";
import { compareMeta, type CompareLookup } from "@/lib/compareMeta";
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

// What this athlete is called and which sports they've competed in, for
// Compare's titles (lib/compareMeta.ts).
const lookup: CompareLookup = (id) => {
  const a = getAthlete(id) ?? xcAthlete(id);
  return a ? { name: profileName(a), ...athleteSports(id) } : null;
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
  const m = compareMeta(await searchParams, lookup);
  if (!m) return FALLBACK;
  return {
    title: m.title,
    description: m.description,
    alternates: { canonical: m.path },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: m.social,
      description: m.description,
      url: m.path,
      images: [m.image],
    },
    twitter: {
      card: "summary_large_image",
      title: m.social,
      description: m.description,
      images: [m.image],
    },
  };
}

export default function ComparePage() {
  return (
    // The athletes come from the URL, read in the browser, so the built page
    // shows this until the script runs: the title and a line where the
    // pickers go, instead of a blank page.
    <Suspense
      fallback={
        <div className="space-y-8">
          <h1 className="page-title">Compare</h1>
          <p className="text-sm text-fg-muted">Loading the comparison…</p>
        </div>
      }
    >
      <CompareClient athletes={[...athletePickerList(), ...xcOnlyAthletes().map(toPicker)]} eventMeta={eventMeta} />
    </Suspense>
  );
}
