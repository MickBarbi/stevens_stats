import { Suspense } from "react";
import type { Metadata } from "next";
import { athletePickerList, events, toPicker, xcDistances, xcOnlyAthletes } from "@/lib/data";
import { xcDistanceName, xcEventId } from "@/lib/xc";
import { pageMetadata } from "@/lib/site";
import CompareClient from "./CompareClient";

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

// The page is built once, so its metadata is the generic one. A shared link
// with athletes in it (/compare?a=..&b=..) gets that matchup's title and card
// from the Compare share function on Vercel instead (lib/compareMeta.ts,
// docs/STATIC_PLAN.md).
export const metadata: Metadata = FALLBACK;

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
