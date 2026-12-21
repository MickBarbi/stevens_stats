import Link from "@/components/ui/Link";
import { CalendarPlus, ExternalLink } from "lucide-react";
import { fullSchedule, schedule } from "@/lib/data";
import { SITE_URL, pageMetadata } from "@/lib/site";
import {
  dateRange,
  placeLabel,
  recapLinks,
  teamsSportLabel,
  todayIso,
  type LinkedMeet,
} from "@/lib/schedule";
import PageHeader from "@/components/ui/PageHeader";
import { MeetRows, SeasonCards, meetSeasons, seasonHref, seasonLabel } from "./seasons";

export const metadata = pageMetadata({
  title: "Meets",
  ogTitle: "Stevens Track & Field — Meet Results",
  path: "/meet",
  description:
    "Every meet the Stevens track & field and cross country teams have " +
    "competed at, back through the program's history — with the team's " +
    "results from each one.",
});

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
          {[placeLabel(m), teamsSportLabel(m), !over && m.time].filter(Boolean).join(" · ")}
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
  const seasons = meetSeasons();
  const total = seasons.reduce((n, s) => n + s.meets.length, 0);
  const [latest, ...earlier] = seasons;
  const upcoming = fullSchedule();
  const today = todayIso();

  return (
    <div>
      <PageHeader title="Meets" />
      <p className="-mt-3 mb-8 text-sm text-fg-muted">
        This season&apos;s schedule and results, then every earlier season
        Stevens has results for: {total} meets in all.
      </p>

      {upcoming.length > 0 && (
        <section id="schedule" className="mb-10 scroll-mt-[calc(104px+env(safe-area-inset-top))]">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="section-title">
              {schedule.season ? `${schedule.season.replace("-", "–")} ` : ""}Schedule
            </h2>
            <a
              href={CALENDAR}
              className="inline-flex items-center gap-1.5 text-sm text-link hover:underline"
            >
              <CalendarPlus className="h-4 w-4" aria-hidden />
              Subscribe in your calendar
            </a>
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
            {upcoming.some((m) => m.xc) && (
              <>
                {" "}(and the{" "}
                <a
                  href="https://stevensducks.com/sports/mens-cross-country/schedule"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-link hover:underline"
                >
                  cross country one
                </a>
                )
              </>
            )}
            , checked three times a week.
          </p>
        </section>
      )}

      <section className="mb-10">
        <h2 className="section-title mb-3">
          <Link href={seasonHref(latest.year)} className="hover:text-link">
            {seasonLabel(latest.year)} Season
          </Link>
        </h2>
        <MeetRows meets={latest.meets} />
      </section>

      {earlier.length > 0 && (
        <section>
          <h2 className="section-title mb-3">Earlier seasons</h2>
          <SeasonCards seasons={earlier} />
        </section>
      )}
    </div>
  );
}
