import { currentSeason, eventLeaderboard, qualifyingStandards, xcLeaderboard } from "@/lib/data";
import { isXcSeason } from "@/lib/xc";
import { pageMetadata } from "@/lib/site";
import { packEventsPage } from "@/lib/eventsPageData";
import EventsClient from "./EventsClient";

export const metadata = pageMetadata({
  title: "Event Leaderboards",
  ogTitle: "Stevens Track & Field — Event Leaderboards",
  path: "/events",
  description:
    "Stevens track & field event leaderboards — season and all-time bests for every " +
    "event, indoor, outdoor and cross country, with MAC and AARTFC conference " +
    "qualifying standards marked on each list.",
});

export default function EventsPage() {
  return (
    <EventsClient
      data={packEventsPage([...eventLeaderboard(), ...xcLeaderboard()], qualifyingStandards)}
      standards={qualifyingStandards}
      // cross country leads mid-August to November (D5), as on the home page
      defaultSeason={isXcSeason() ? "xc" : currentSeason()}
    />
  );
}
