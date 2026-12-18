import Link from "next/link";
import { CalendarPlus, ExternalLink, Rss } from "lucide-react";
import { allMeets, linkedSchedule, schedule, seasonYearOf } from "@/lib/data";
import { SITE_URL, pageMetadata } from "@/lib/site";
import {
  dateRange,
  placeLabel,
  recapLinks,
  teamsLabel,
  todayIso,
  type LinkedMeet,
} from "@/lib/schedule";
import PageHeader from "@/components/ui/PageHeader";

export const metadata = pageMetadata({
  title: "Meets",
  ogTitle: "Stevens Track & Field — Meet Results",
  path: "/meet",
  description:
    "Every meet the Stevens track & field team has competed at, indoor and " +
    "outdoor, back through the program's history — with the team's results " +
    "from each one.",
});

const longDate = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

const seasonLabel = (yr: number) => `${yr - 1}–${String(yr).slice(-2)}`;

// webcal:// makes phones offer "subscribe" instead of a one-time import
const CALENDAR = `webcal://${SITE_URL.replace(/^https?:\/\//, "")}/schedule.ics`;

/** One schedule row. Finished meets link to our results and the Stevens
 *  Athletics write-ups; upcoming ones to the meet's own page. */
function ScheduleRow({ m, today }: { m: LinkedMeet; today: string }) {
  const over = m.done || m.end < today || m.results.length > 0;
  const recaps = recapLinks(m.recaps);
  return (
    <li className="flex flex-col gap-0.5 px-4 py-2.5 sm:flex-row sm:items-baseline sm:gap-4">
      <span
        className={`whitespace-nowrap text-sm sm:w-40 sm:shrink-0 ${
          over ? "text-fg-subtle" : "font-medium text-fg"
        }`}
      >
        {dateRange(m.start, m.end)}
      </span>
      <span className="min-w-0 flex-1">
        <span className={over ? "text-fg-muted" : "font-medium text-fg"}>{m.name}</span>
        <span className="block text-xs text-fg-subtle">
          {[placeLabel(m), teamsLabel(m.teams), !over && m.time].filter(Boolean).join(" · ")}
        </span>
      </span>
      <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm sm:justify-end">
        {m.results.map((r) => (
          <Link key={r.slug} href={`/meet/${r.slug}`} className="text-link hover:underline">
            {m.results.length > 1 ? r.name : "Results"}
          </Link>
        ))}
        {recaps.map((r) => (
          <a
            key={r.url}
            href={r.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-link hover:underline"
          >
            {r.label} <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        ))}
        {!over && m.info && (
          <a
            href={m.info}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-link hover:underline"
          >
            Meet info <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        )}
      </span>
    </li>
  );
}

export default function MeetsIndexPage() {
  const meets = allMeets(); // already newest-first
  const upcoming = linkedSchedule();
  const today = todayIso();

  // group into competitive years (Dec rolls forward, like the rest of the site)
  const groups: { year: number; meets: typeof meets }[] = [];
  for (const m of meets) {
    const y = seasonYearOf(new Date(`${m.date}T00:00:00`));
    const last = groups[groups.length - 1];
    if (last && last.year === y) last.meets.push(m);
    else groups.push({ year: y, meets: [m] });
  }

  return (
    <div>
      <PageHeader title="Meets" />
      <p className="-mt-3 mb-8 text-sm text-fg-muted">
        This season&apos;s schedule, then every meet Stevens has competed at,
        newest first — {meets.length} in all.
      </p>

      {upcoming.length > 0 && (
        <section id="schedule" className="mb-10 scroll-mt-[calc(104px+env(safe-area-inset-top))]">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="section-title">
              {schedule.season ? `${schedule.season.replace("-", "–")} ` : ""}Schedule
            </h2>
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              <a
                href={CALENDAR}
                className="inline-flex items-center gap-1.5 text-sm text-link hover:underline"
              >
                <CalendarPlus className="h-4 w-4" aria-hidden />
                Subscribe in your calendar
              </a>
              <a
                href="/feed.xml"
                title="An RSS feed: paste this link into a feed reader to get each weekend's results"
                className="inline-flex items-center gap-1.5 text-sm text-link hover:underline"
              >
                <Rss className="h-4 w-4" aria-hidden />
                Follow results (RSS)
              </a>
            </span>
          </div>
          <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface-raised">
            {upcoming.map((m) => (
              <ScheduleRow key={`${m.start}-${m.name}`} m={m} today={today} />
            ))}
          </ul>
          <p className="mt-2 text-xs text-fg-subtle">
            From the{" "}
            <a
              href="https://stevensducks.com/sports/mens-track-and-field/schedule"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-link hover:underline"
            >
              Stevens Athletics schedule
            </a>
            , checked three times a week.
          </p>
        </section>
      )}

      <div className="space-y-8">
        {groups.map((g) => (
          <section key={g.year}>
            <h2 className="section-title mb-3">{seasonLabel(g.year)} Season</h2>
            <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface-raised">
              {g.meets.map((m) => (
                <li key={m.slug}>
                  <Link
                    href={`/meet/${m.slug}`}
                    className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-4 py-2.5 transition-colors hover:bg-surface"
                  >
                    <span className="font-medium text-fg">{m.name}</span>
                    <span className="text-xs text-fg-subtle">
                      {longDate(m.date)} · {m.athlete_count}{" "}
                      {m.athlete_count === 1 ? "athlete" : "athletes"} ·{" "}
                      {m.event_count} {m.event_count === 1 ? "event" : "events"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
