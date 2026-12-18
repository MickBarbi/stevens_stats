import { activeAthletes, getAthlete, resultsLogForAthlete, type LogRelay, type LogRow } from "@/lib/data";
import { abs, deltaText, h, markText, rss, type RssItem } from "@/lib/rss";

// One athlete's results as a feed: an item per meet, with each event's mark
// and what it meant (PB, SB, all-time rank, qualifier). For following one
// person without checking the site. Current athletes only: a graduated
// athlete has no new results coming, so there's no feed to follow (their
// URL 404s).
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return activeAthletes().map((a) => ({ athleteId: String(a.athlete_id) }));
}

const MEETS = 25; // enough for a full season and then some

/** What a result meant, at the time: "PB, −0.21", "SB", "#4 all-time". */
const tags = (r: LogRow): string[] =>
  [
    r.all_time_rank === 1
      ? "school record"
      : r.all_time_rank != null && `#${r.all_time_rank} all-time`,
    r.pb
      ? r.pb_delta != null
        ? `PB, ${deltaText(r.pb_delta, r.event_id)}`
        : "PB (first time)"
      : r.sb && "SB",
    r.qualifier && `${r.qualifier === "aartfc" ? "AARTFC" : "MAC"} qualifier`,
  ].filter(Boolean) as string[];

const line = (r: LogRow) => {
  const t = tags(r);
  return `${r.event_name} ${markText(r.mark, r.event_id)}${t.length ? ` (${t.join(", ")})` : ""}`;
};

const LEG = ["", "1st", "2nd", "3rd", "4th"];

const relayLine = (r: LogRelay) => {
  const t = [
    r.leg > 0 && `${LEG[r.leg]} leg`,
    r.all_time_rank === 1
      ? "school record"
      : r.all_time_rank != null && `#${r.all_time_rank} all-time`,
  ].filter(Boolean);
  return `${r.event} ${markText(r.mark, 0)}${t.length ? ` (${t.join(", ")})` : ""}`;
};

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ athleteId: string }> }
) {
  const { athleteId } = await params;
  const a = getAthlete(Number(athleteId))!;
  const name = `${a.nickname ?? a.first_name} ${a.last_name}`;
  const profile = abs(`/athlete/${a.athlete_id}`);

  const items: RssItem[] = resultsLogForAthlete(a.athlete_id)
    .seasons.flatMap((s) => s.meets) // newest first
    .slice(0, MEETS)
    .map((m) => {
      const lines = [...m.rows.map(line), ...m.relays.map(relayLine)];
      const lead = lines.slice(0, 2);
      const more = lines.length - lead.length;
      return {
        title: `${name} at ${m.name}: ${lead.join("; ")}${more > 0 ? `; +${more} more` : ""}`,
        link: m.slug ? abs(`/meet/${m.slug}`) : `${profile}#results`,
        guid: `stevens-stats-athlete-${a.athlete_id}-${m.key}`,
        date: m.date,
        html:
          `<ul>${lines.map((l) => `<li>${h(l)}</li>`).join("")}</ul>` +
          `<p><a href="${profile}">${h(name)}'s profile</a>` +
          (m.slug ? ` · <a href="${abs(`/meet/${m.slug}`)}">every Stevens result from the meet</a>` : "") +
          `</p>`,
      };
    });

  return rss({
    title: `${name} — Stevens Track & Field results`,
    description: `${name}'s meet-by-meet results for Stevens track & field: marks, PBs, season bests and all-time team ranks.`,
    path: `/athlete/${a.athlete_id}/feed.xml`,
    items,
  });
}
