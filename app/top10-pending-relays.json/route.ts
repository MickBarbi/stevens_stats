import { relayList, relayResults, seasonName } from "@/lib/data";
import { formatMark } from "@/lib/format";

// Relay times that would make an all-time top-10 list but aren't on it yet
// (one team per season: the season's fastest). Written out at build like
// /top10-pending.json; the data refresh reports new ones
// (scraper/top10_report.py).
export const dynamic = "force-static";
export function GET() {
  return Response.json(
    relayResults()
      .filter((r) => r.all_time_pending)
      .map((r) => {
        const season = seasonName(r.season);
        const listed = relayList(r.event, r.gender, season)?.entries.find(
          (e) => e.year === r.season_year
        );
        return {
          event_name: r.event,
          gender: r.gender,
          season,
          season_year: r.season_year,
          mark: r.mark,
          mark_display: formatMark(r.mark, "time"),
          date: r.date,
          meet: r.meet_name,
          meet_slug: r.meet_slug,
          result_link: r.link,
          rank: r.all_time_rank,
          // what the list has for that season now, if anything
          list_rank: listed?.rank ?? null,
          list_mark: listed?.mark ?? null,
          legs: r.legs.map((l) => l.name),
        };
      })
  );
}
