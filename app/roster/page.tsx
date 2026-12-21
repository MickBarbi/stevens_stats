import { rosterEntries, events } from "@/lib/data";
import { isFormerAthlete } from "@/lib/athlete";
import { pageMetadata } from "@/lib/site";
import { XC_LIST_DISTANCES, xcDistanceName, xcEventId } from "@/lib/xc";
import RosterClient from "./RosterClient";

// the cross country list distances, as stand-in events for the filter
const xcEvents = [...new Set([...XC_LIST_DISTANCES.m, ...XC_LIST_DISTANCES.f])].map((d) => ({
  event_id: xcEventId(d),
  event_name: `${xcDistanceName(d)} XC`,
  higher_is_better: false,
}));

export const metadata = pageMetadata({
  title: "Roster",
  ogTitle: "Stevens Track & Field Roster",
  path: "/roster",
  description:
    "The full Stevens Institute of Technology track & field and cross country roster — every athlete " +
    "with their event specialties, class year and personal bests. Filter by event, " +
    "class year or gender, and browse alumni back to 2010.",
});

export default function RosterPage() {
  return (
    <RosterClient
      current={rosterEntries().filter((e) => !isFormerAthlete(e.athlete))}
      events={[
        ...events.map((e) => ({
          event_id: e.event_id,
          event_name: e.event_name,
          higher_is_better: e.higher_is_better,
        })),
        ...xcEvents,
      ]}
    />
  );
}
