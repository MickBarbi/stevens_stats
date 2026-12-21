// The meet schedule (data/schedule.json, written by scraper/schedule.py from
// stevensducks.com): types and display helpers. No data imports, so client
// components (the next-meet card) can use it without pulling in lib/data.

export type Team = "m" | "f";

export type ScheduleRecap = { team: Team; date: string; url: string };

export type ScheduleMeet = {
  name: string;
  start: string; // YYYY-MM-DD
  end: string; // same as start for a one-day meet
  time: string | null; // first day's start time, when the schedule lists one
  city: string | null;
  venue: string | null;
  teams: Team[];
  info: string | null; // the meet's own page (host site)
  recaps: ScheduleRecap[]; // Stevens Athletics stories, once it's done
  done: boolean;
  xc?: boolean; // from the cross country schedule (lib/data fullSchedule)
};

export type Schedule = {
  season: string | null; // "2026-27"
  source: string;
  meets: ScheduleMeet[];
};

/** A schedule meet plus our meet pages for it (added at build, lib/data). */
export type LinkedMeet = ScheduleMeet & { results: { name: string; slug: string }[] };

const day = (iso: string) => new Date(`${iso}T00:00:00`);

/** "Sat, Jan 16" / "Fri–Sat, Jan 29–30" / "Sat–Sun, Jan 31–Feb 1". */
export const dateRange = (start: string, end: string): string => {
  const a = day(start);
  const b = day(end);
  const wd = (d: Date) => d.toLocaleDateString("en-US", { weekday: "short" });
  const md = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  if (start === end) return `${wd(a)}, ${md(a)}`;
  const sameMonth = a.getMonth() === b.getMonth();
  return `${wd(a)}–${wd(b)}, ${md(a)}–${sameMonth ? b.getDate() : md(b)}`;
};

export const teamsLabel = (teams: Team[]): string =>
  teams.length === 2 ? "Men & women" : teams[0] === "m" ? "Men" : "Women";

/** "Men & women", or "Men & women · Cross country" for an XC meet. */
export const teamsSportLabel = (m: Pick<ScheduleMeet, "teams" | "xc">): string =>
  m.xc ? `${teamsLabel(m.teams)} · Cross country` : teamsLabel(m.teams);

export const placeLabel = (m: Pick<ScheduleMeet, "city" | "venue">): string =>
  [m.venue, m.city].filter(Boolean).join(", ");

/** Today as YYYY-MM-DD in the visitor's time zone. */
export const todayIso = (now: Date = new Date()): string =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;

/** The meet on now, or the next one: the first whose last day isn't over. */
export const nextMeet = <M extends ScheduleMeet>(meets: M[], today: string): M | null =>
  meets.find((m) => m.end >= today) ?? null;

/** "Today", "Tomorrow", "In 5 days", "On now" (day 2 of a 2-day meet). */
export const countdown = (m: ScheduleMeet, today: string): string => {
  if (today >= m.start) return m.start === m.end ? "Today" : "On now";
  const days = Math.round((day(m.start).getTime() - day(today).getTime()) / 86_400_000);
  return days === 1 ? "Tomorrow" : `In ${days} days`;
};

/** Recap links labelled for display: "Men's recap", or "Women's recap (Fri)"
 *  when a team has one per day. */
export const recapLinks = (recaps: ScheduleRecap[]): { label: string; url: string }[] =>
  recaps.map((r) => {
    const perTeam = recaps.filter((x) => x.team === r.team).length;
    const who = r.team === "m" ? "Men's" : "Women's";
    const wd = day(r.date).toLocaleDateString("en-US", { weekday: "short" });
    return { label: perTeam > 1 ? `${who} recap (${wd})` : `${who} recap`, url: r.url };
  });
