import { weeklyRecaps, type RecapStandout } from "@/lib/data";
import { abs, deltaText, h, markText, rss, type RssItem } from "@/lib/rss";
import { recapLinks } from "@/lib/schedule";

// The team feed: one item per week of meets (the same totals and standouts as
// the home page's "Latest meets" card) plus one item per new school-record or
// all-time top-10 mark. Linked only from <head> (feed readers find it from any
// page); no visible link, since most fans don't use feed readers. Rebuilt with the site, so it updates
// whenever the data does.
export const dynamic = "force-static";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (xs: string[]) =>
  xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} & ${xs.at(-1)}`;

const allTime = (s: RecapStandout) =>
  s.rank === 1 ? "school record" : `#${s.rank} all-time`;

const standoutLine = (s: RecapStandout) => {
  const why =
    s.kind === "sr" || s.kind === "top10"
      ? allTime(s)
      : s.kind === "qual"
        ? `${s.qualifier === "aartfc" ? "AARTFC" : "MAC"} qualifier`
        : s.pb_delta != null
          ? `PB, ${deltaText(s.pb_delta, s.event_id)}`
          : "PB";
  return (
    `<a href="${abs(`/athlete/${s.athlete_id}`)}">${h(s.name)}</a>, ` +
    `${h(s.event_name)} ${h(markText(s.mark, s.event_id))} (${h(why)})`
  );
};

export function GET() {
  const items: RssItem[] = [];
  for (const w of weeklyRecaps()) {
    const stats = [
      plural(w.athletes, "athlete"),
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
      items.push({
        title:
          s.rank === 1
            ? `School record: ${s.name}, ${s.event_name} ${markText(s.mark, s.event_id)}`
            : `${s.name}: ${s.event_name} ${markText(s.mark, s.event_id)}, #${s.rank} all-time`,
        link: abs(`/athlete/${s.athlete_id}#results`),
        guid: `stevens-stats-mark-${s.athlete_id}-${s.event_id}-${s.date}-${s.mark}`,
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
