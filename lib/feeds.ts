// The RSS feeds, kept off the live site for now (no one subscribed, and every
// served file counts against the hosting quota) but kept building so they're
// ready for an email digest or for serving again: to put the team feed back,
// add app/feed.xml/route.ts with `export const dynamic = "force-static";
// export const GET = teamFeed;` (the athlete feed the same way under
// app/athlete/[athleteId]/feed.xml, with generateStaticParams over
// activeAthletes()), and list it in the <head> alternates.
import {
  getAthlete,
  parseMeetLink,
  resultsLogForAthlete,
  weeklyRecaps,
  type LogRelay,
  type LogRow,
  type RecapStandout,
} from "@/lib/data";
import { abs, deltaText, h, markText, rss, type RssItem } from "@/lib/rss";
import { recapLinks } from "@/lib/schedule";
import { profileName } from "./athlete";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (xs: string[]) =>
  xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} & ${xs.at(-1)}`;

const allTime = (s: RecapStandout) =>
  s.rank === 1 ? "school record" : `#${s.rank} all-time`;

const standoutLine = (s: RecapStandout) => {
  const why =
    s.kind === "sr" || s.kind === "top10" || s.kind === "title"
      ? [s.title, s.rank != null && allTime(s)].filter(Boolean).join(", ")
      : s.kind === "qual"
        ? `${s.qualifier === "aartfc" ? "AARTFC" : "MAC"} qualifier`
        : s.pb_delta != null
          ? `PB, ${deltaText(s.pb_delta, s.event_id)}`
          : "PB";
  if (s.athlete_id == null)
    return (
      `${h(s.name)} ${h(markText(s.mark, s.event_id))} (${h(why)}): ` +
      (s.relay ?? [])
        .map((l) =>
          l.athlete_id ? `<a href="${abs(`/athlete/${l.athlete_id}`)}">${h(l.name)}</a>` : h(l.name)
        )
        .join(", ")
    );
  return (
    `<a href="${abs(`/athlete/${s.athlete_id}`)}">${h(s.name)}</a>, ` +
    `${h(s.event_name)} ${h(markText(s.mark, s.event_id))} (${h(why)})`
  );
};

/** The team feed: one item per week of meets (the same totals and standouts as
 *  the home page's "Latest meets" card) plus one item per new school-record or
 *  all-time top-10 mark. */
export function teamFeed(): Response {
  const items: RssItem[] = [];
  for (const w of weeklyRecaps()) {
    const stats = [
      plural(w.athletes, "athlete"),
      w.titles > 0 && plural(w.titles, "title"),
      w.relays > 0 && plural(w.relays, "relay"),
      w.pbs > 0 && plural(w.pbs, "PB"),
      w.sbs > 0 && plural(w.sbs, "SB"),
      w.records > 0 && plural(w.records, "school record"),
      w.top10 > 0 && plural(w.top10, "top-10 mark"),
      w.qualifiers > 0 && plural(w.qualifiers, "new qualifier"),
    ].filter(Boolean) as string[];
    const meetLinks = w.meets.map(
      (m) => `<a href="${abs(`/meet/${m.slug}`)}">${h(m.name)}</a>`
    );
    const html = [
      `<p>${h(stats.join(" · "))}</p>`,
      w.standouts.length > 0 &&
        `<p><strong>Standouts</strong></p><ul>${w.standouts
          .map((s) => `<li>${standoutLine(s)}</li>`)
          .join("")}</ul>`,
      `<p>Every result: ${meetLinks.join(" · ")}</p>`,
      w.recaps.length > 0 &&
        `<p>Stevens Athletics: ${recapLinks(w.recaps)
          .map((l) => `<a href="${h(l.url)}">${h(l.label)}</a>`)
          .join(" · ")}</p>`,
    ]
      .filter(Boolean)
      .join("");
    items.push({
      title: `${list(w.meets.map((m) => m.name))}: ${stats.slice(0, 3).join(", ")}`,
      link: abs(`/meet/${w.meets.at(-1)!.slug}`), // the week's latest meet
      guid: `stevens-stats-week-${w.week}`,
      date: w.end,
      html,
    });

    for (const s of w.marks) {
      const what =
        s.athlete_id == null
          ? `${s.name} ${markText(s.mark, s.event_id)}` // "Men's 4x400 Relay 3:21.45"
          : `${s.name}, ${s.event_name} ${markText(s.mark, s.event_id)}`;
      items.push({
        title:
          s.rank === 1
            ? `School record: ${what}`
            : `${s.athlete_id == null ? what : `${s.name}: ${s.event_name} ${markText(s.mark, s.event_id)}`}, #${s.rank} all-time`,
        link:
          s.athlete_id == null
            ? abs(`/meet/${parseMeetLink(s.result_link)?.slug ?? w.meets.at(-1)!.slug}#relays`)
            : abs(`/athlete/${s.athlete_id}#results`),
        guid:
          s.athlete_id == null
            ? `stevens-stats-relay-${s.name.replace(/\W+/g, "-")}-${s.date}-${s.mark}`
            : `stevens-stats-mark-${s.athlete_id}-${s.event_id}-${s.date}-${s.mark}`,
        date: s.date,
        html:
          `<p>${standoutLine(s)}</p>` +
          (s.pending
            ? `<p>A new all-time top-10 mark; the team's list hasn't been updated with it yet.</p>`
            : "") +
          `<p><a href="${abs("/records")}">The all-time top-10 lists</a></p>`,
      });
    }
  }
  return rss({
    title: "Stevens Track & Field results",
    description:
      "New Stevens track & field results each meet weekend, plus every new school record and all-time top-10 mark.",
    path: "/feed.xml",
    items,
  });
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

/** One athlete's results as a feed: an item per meet, with each event's mark
 *  and what it meant (PB, SB, all-time rank, qualifier). Meant for current
 *  athletes (a graduate has no new results coming). */
export function athleteFeed(athleteId: number): Response {
  const a = getAthlete(athleteId)!;
  const name = profileName(a);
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
