// The meets list, one competitive year at a time (cross country, indoor and
// outdoor of the same year together; fall and December roll forward, like
// the rest of the site). /meet shows the latest year and a card per earlier
// one; each year has its own page, /meet/season/2024-25, so no page lists
// all 500+ meets.
import Link from "@/components/ui/Link";
import { ordinal } from "@/lib/format";
import { allMeets, seasonYearOf, xcMeets, type XcMeet } from "@/lib/data";
import { xcRaceQualifier } from "@/lib/xc";

/** One row of the list: a track meet or a cross country meet. */
export type ListMeet = { slug: string; name: string; date: string; detail: string; kind: MeetKind };

/** Which part of the year a meet is in: cross country, indoor or outdoor. */
type MeetKind = "xc" | "indoor" | "outdoor";

export type MeetSeason = { year: number; meets: ListMeet[]; xc: number; indoor: number; outdoor: number };

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** "Men 4th of 12 · Women 6th of 14", or the runner count when Stevens
 *  wasn't scored as a team. */
const xcDetail = (m: XcMeet): string => {
  const races = [...m.races].sort((a, b) => (a.sex === b.sex ? 0 : a.sex === "m" ? -1 : 1));
  const scored = races.filter((r) => r.stevens?.place != null);
  const parts = scored.map((r) => {
    const teams = r.teams.filter((t) => t.place != null).length;
    // the race's name ("Champ", "Open") only when Stevens had two scored
    // teams of the same sex there
    const twin = scored.some((x) => x !== r && x.sex === r.sex);
    const q = twin ? xcRaceQualifier(r.title, m.name) : null;
    return `${r.sex === "m" ? "Men" : "Women"}${q ? ` (${q})` : ""} ${ordinal(r.stevens!.place!)} of ${teams}`;
  });
  if (parts.length > 0) return parts.join(" · ");
  const runners = new Set(m.races.flatMap((r) => r.runners.filter((u) => u.time != null).map((u) => u.tfrrs_id ?? u.name))).size;
  return plural(runners, "runner");
};

let _seasons: MeetSeason[] | null = null;

/** Every competitive year with meets, newest first. */
export const meetSeasons = (): MeetSeason[] => {
  if (_seasons) return _seasons;
  const byYear = new Map<number, MeetSeason>();
  const season = (year: number) =>
    byYear.get(year) ??
    byYear.set(year, { year, meets: [], xc: 0, indoor: 0, outdoor: 0 }).get(year)!;
  for (const m of allMeets()) {
    const s = season(seasonYearOf(new Date(`${m.date}T00:00:00`)));
    s.meets.push({
      slug: m.slug,
      name: m.name,
      date: m.date,
      detail: `${plural(m.athlete_count, "athlete")} · ${plural(m.event_count, "event")}`,
      kind: m.results[0]?.season === "i" ? "indoor" : "outdoor",
    });
    if (m.results[0]?.season === "i") s.indoor++;
    else s.outdoor++;
  }
  for (const m of xcMeets()) {
    const s = season(m.year);
    s.meets.push({ slug: m.slug, name: m.name, date: m.date, detail: xcDetail(m), kind: "xc" });
    s.xc++;
  }
  // newest first, by date (a stable sort keeps each source's own order on a
  // shared date)
  for (const s of byYear.values()) s.meets.sort((a, b) => b.date.localeCompare(a.date));
  return (_seasons = [...byYear.values()].sort((a, b) => b.year - a.year));
};

/** "2024–25" */
export const seasonLabel = (yr: number) => `${yr - 1}–${String(yr).slice(-2)}`;
/** "2024-25", the season's URL segment */
export const seasonSlug = (yr: number) => `${yr - 1}-${String(yr).slice(-2)}`;
export const seasonHref = (yr: number) => `/meet/season/${seasonSlug(yr)}`;

const longDate = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

/** "5 cross country · 14 indoor · 12 outdoor" */
export const seasonCounts = (s: MeetSeason) =>
  [
    s.xc > 0 && `${s.xc} cross country`,
    s.indoor > 0 && `${s.indoor} indoor`,
    s.outdoor > 0 && `${s.outdoor} outdoor`,
  ]
    .filter(Boolean)
    .join(" · ");

const GROUPS: { kind: MeetKind; label: string }[] = [
  { kind: "outdoor", label: "Outdoor" },
  { kind: "indoor", label: "Indoor" },
  { kind: "xc", label: "Cross Country" },
];

/** One year's meets: outdoor, indoor, then cross country (the year's
 *  parts, latest first), each newest first under its own heading. */
export function MeetRows({ meets }: { meets: ListMeet[] }) {
  return (
    <div className="space-y-6">
      {GROUPS.map(({ kind, label }) => {
        const shown = meets.filter((m) => m.kind === kind);
        if (shown.length === 0) return null;
        return (
          <section key={kind}>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-fg-muted">
              {label} <span className="font-normal normal-case tracking-normal text-fg-subtle">· {shown.length}</span>
            </h3>
            {/* row styles live in .meet-rows (globals.css): written once,
                not on each link */}
            <ul className="meet-rows divide-y divide-border overflow-hidden rounded-card border border-border bg-surface-raised">
              {shown.map((m) => (
                <li key={m.slug}>
                  <Link href={`/meet/${m.slug}`}>
                    <span className="font-medium text-fg">{m.name}</span>
                    <span className="text-xs text-fg-subtle">
                      {longDate(m.date)} · {m.detail}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** A card per season, linking to its page. */
export function SeasonCards({ seasons }: { seasons: MeetSeason[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {seasons.map((s) => (
        <li key={s.year}>
          <Link
            href={seasonHref(s.year)}
            className="block h-full rounded-card border border-border bg-surface-raised px-4 py-3 transition-colors hover:border-link"
          >
            <span className="block font-semibold text-fg">{seasonLabel(s.year)}</span>
            <span className="block text-xs text-fg-subtle">
              {plural(s.meets.length, "meet")}
              <span className="hidden sm:inline"> · {seasonCounts(s)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
