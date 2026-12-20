// The meets list, one competitive year at a time (indoor and outdoor of the
// same year together; December rolls forward, like the rest of the site).
// /meet shows the latest year and a card per earlier one; each year has its
// own page, /meet/season/2024-25, so no page lists all 400+ meets.
import Link from "@/components/ui/Link";
import { allMeets, seasonYearOf, type Meet } from "@/lib/data";

export type MeetSeason = { year: number; meets: Meet[]; indoor: number; outdoor: number };

let _seasons: MeetSeason[] | null = null;

/** Every competitive year with meets, newest first. */
export const meetSeasons = (): MeetSeason[] => {
  if (_seasons) return _seasons;
  const out: MeetSeason[] = [];
  for (const m of allMeets()) {
    // already newest-first
    const y = seasonYearOf(new Date(`${m.date}T00:00:00`));
    let last = out.at(-1);
    if (!last || last.year !== y) out.push((last = { year: y, meets: [], indoor: 0, outdoor: 0 }));
    last.meets.push(m);
    if (m.results[0]?.season === "i") last.indoor++;
    else last.outdoor++;
  }
  return (_seasons = out);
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

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** "14 indoor · 12 outdoor" */
export const seasonCounts = (s: MeetSeason) =>
  [s.indoor > 0 && `${s.indoor} indoor`, s.outdoor > 0 && `${s.outdoor} outdoor`]
    .filter(Boolean)
    .join(" · ");

/** One year's meets, newest first. */
export function MeetRows({ meets }: { meets: Meet[] }) {
  return (
    // row styles live in .meet-rows (globals.css): written once, not on
    // each link
    <ul className="meet-rows divide-y divide-border overflow-hidden rounded-card border border-border bg-surface-raised">
      {meets.map((m) => (
        <li key={m.slug}>
          <Link href={`/meet/${m.slug}`}>
            <span className="font-medium text-fg">{m.name}</span>
            <span className="text-xs text-fg-subtle">
              {longDate(m.date)} · {plural(m.athlete_count, "athlete")} ·{" "}
              {plural(m.event_count, "event")}
            </span>
          </Link>
        </li>
      ))}
    </ul>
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
