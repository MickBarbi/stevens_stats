import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { latestResults, relayResults, type FeedResult, type RelayResult } from "@/lib/data";
import { formatMark, markKind } from "@/lib/format";
import Badge from "@/components/ui/Badge";
import AllTimeBadge from "@/components/AllTimeBadge";
import Place from "@/components/ui/Place";
import EmptyState from "@/components/ui/EmptyState";
import ShowMore from "@/components/ui/ShowMore";
import RelayName from "@/components/ui/RelayName";

// Each meet opens on its highlights: up to this many athletes, the most
// notable first (the weekend recap's scoring: records, titles, top-10 marks,
// qualifiers, PBs), so a big meet doesn't open on its sprinters just because
// they come first in event order. "Show all" swaps in the full list.
const PREVIEW = 10;

const dateLabel = (iso: string, withYear = true) =>
  new Date(iso + "T00:00:00").toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
  });

/** "Sat, Dec 13, 2026", or "Fri, Dec 12 – Sat, Dec 13, 2026" over two days */
const datesLabel = (first: string, last: string) =>
  first === last ? dateLabel(first) : `${dateLabel(first, false)} – ${dateLabel(last)}`;

type Group = {
  meet: { name: string; slug: string };
  first: string;
  last: string;
  items: FeedResult[]; // event order
  preview: FeedResult[]; // each athlete's most notable result, best first
  relays: RelayResult[];
};

/** Up to `PREVIEW` athletes, one row each (their most notable result). */
const previewOf = (items: FeedResult[]): FeedResult[] => {
  const order = new Map(items.map((r, i) => [r, i]));
  const byAthlete = new Map<number, FeedResult>();
  // items are in event order, so a tie keeps the earlier event
  for (const r of items) {
    const cur = byAthlete.get(r.athlete.athlete_id);
    if (!cur || r.highlight > cur.highlight) byAthlete.set(r.athlete.athlete_id, r);
  }
  return [...byAthlete.values()]
    .sort((a, b) => b.highlight - a.highlight || order.get(a)! - order.get(b)!)
    .slice(0, PREVIEW);
};

/** "Men's 4x400 Relay · B · Finals" */
const relayLabel = (r: RelayResult) =>
  [`${r.gender === "m" ? "Men's" : "Women's"} ${r.event}`, r.team, r.round]
    .filter(Boolean)
    .join(" · ");

// One line per result once the meet's column is wide enough (a container
// query, so it fits a half-width column side by side too); two lines below.
const LIST =
  "overflow-hidden rounded-card border border-border bg-surface-raised @xl:grid @xl:grid-cols-[minmax(0,1fr)_auto_auto_auto]";

function ResultRow({ r }: { r: FeedResult }) {
  const kind = markKind(r.event_id);
  const name = `${r.athlete.nickname ? r.athlete.nickname : r.athlete.first_name} ${r.athlete.last_name}`;

  const markEl = r.result_link ? (
    <a
      href={r.result_link}
      target="_blank"
      rel="noopener noreferrer"
      className="text-fg no-underline hover:text-brand-ink hover:underline"
    >
      {formatMark(r.mark, kind)}
    </a>
  ) : (
    formatMark(r.mark, kind)
  );

  const badges = (
    <>
      <Place place={r.place} prelim={r.round === "P"} />
      <AllTimeBadge rank={r.all_time_rank} pending={r.all_time_pending} />
      {r.is_personal_best && <Badge kind="pb" />}
      {!r.is_personal_best && r.is_season_best && <Badge kind="sb" />}
    </>
  );

  const pbCtx =
    !r.is_personal_best && r.pb_mark != null ? (
      <span className="whitespace-nowrap text-xs text-fg-subtle">PB {formatMark(r.pb_mark, kind)}</span>
    ) : null;

  return (
    <li
      className={`flex flex-col gap-0.5 border-b border-border px-4 py-2.5 last:border-0 @xl:col-span-full @xl:grid @xl:grid-cols-subgrid @xl:items-baseline @xl:gap-x-4 @xl:gap-y-0 ${
        r.is_personal_best ? "feed-pb" : ""
      }`}
    >
      {/* line 1 (narrow) / the whole row (wide, via `contents`) */}
      <div className="flex items-baseline justify-between gap-3 @xl:contents">
        <Link
          href={`/athlete/${r.athlete.athlete_id}`}
          className="min-w-0 truncate font-medium text-fg hover:text-link"
        >
          {name}
        </Link>

        <span className="hidden whitespace-nowrap text-right text-sm text-fg-muted @xl:block">
          {r.event_name}
        </span>

        <span className="shrink-0 font-mono tabular-nums text-fg @xl:text-right">{markEl}</span>

        <span className="hidden items-baseline gap-2 @xl:flex">
          {badges}
          {pbCtx}
        </span>
      </div>

      {/* line 2 (narrow only): event · badges · PB */}
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm text-fg-muted @xl:hidden">
        <span>{r.event_name}</span>
        {badges}
        {pbCtx}
      </div>
    </li>
  );
}

export default function LatestResults() {
  const results = latestResults();

  if (results.length === 0) {
    return (
      <EmptyState icon={CalendarClock} title="No results in yet">
        Marks show up here as soon as the season gets going — check back after
        the next meet.
      </EmptyState>
    );
  }

  const byMeet = new Map<string, Group>();
  for (const r of results) {
    if (!r.meet) continue;
    const g = byMeet.get(r.meet.slug);
    if (!g) {
      byMeet.set(r.meet.slug, { meet: r.meet, first: r.date, last: r.date, items: [r], preview: [], relays: [] });
      continue;
    }
    g.items.push(r);
    if (r.date < g.first) g.first = r.date;
    if (r.date > g.last) g.last = r.date;
  }
  // most recent first: on the left when they sit side by side
  const groups = [...byMeet.values()].sort(
    (a, b) => b.last.localeCompare(a.last) || b.first.localeCompare(a.first)
  );
  const relays = relayResults();
  for (const g of groups) {
    // the feed is newest day first; within a meet, read the days in order
    // (a stable sort keeps each day's event order)
    g.items.sort((a, b) => a.date.localeCompare(b.date));
    g.preview = previewOf(g.items);
    g.relays = relays.filter((r) => r.meet_slug === g.meet.slug);
  }

  return (
    <div className={groups.length > 1 ? "grid gap-x-6 gap-y-8 lg:grid-cols-2" : ""}>
      {groups.map((g) => (
        <div key={g.meet.slug} className="@container min-w-0">
          <h3 className="mb-2 flex flex-wrap items-baseline gap-x-2 text-xs font-semibold uppercase tracking-wide text-fg-subtle">
            <span>{datesLabel(g.first, g.last)}</span>
            <span aria-hidden className="opacity-60">
              ·
            </span>
            <Link
              href={`/meet/${g.meet.slug}`}
              className="font-medium normal-case text-fg-muted hover:text-brand-ink hover:underline"
            >
              {g.meet.name}
            </Link>
          </h3>

          {g.items.length > g.preview.length ? (
            <ShowMore
              hidden={g.items.length - g.preview.length}
              more={`Show all ${g.items.length} results`}
              less="Show highlights"
            >
              <ul className={`show-more-preview ${LIST}`}>
                {g.preview.map((r) => (
                  <ResultRow key={r.performance_id} r={r} />
                ))}
              </ul>
              <ul className={`show-more-full ${LIST}`}>
                {g.items.map((r) => (
                  <ResultRow key={r.performance_id} r={r} />
                ))}
              </ul>
            </ShowMore>
          ) : (
            <ul className={LIST}>
              {g.items.map((r) => (
                <ResultRow key={r.performance_id} r={r} />
              ))}
            </ul>
          )}

          {g.relays.length > 0 && (
            <ul className="mt-2 divide-y divide-border overflow-hidden rounded-card border border-border bg-surface-raised">
              {g.relays.map((r) => (
                <li key={r.key} className="px-4 py-2.5">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                    <span className="min-w-0 font-medium text-fg">{relayLabel(r)}</span>
                    <a
                      href={r.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-auto shrink-0 font-mono tabular-nums text-fg no-underline hover:text-brand-ink hover:underline"
                    >
                      {formatMark(r.mark, "time")}
                    </a>
                    <Place place={r.place} prelim={!!r.round && !/^f/i.test(r.round)} />
                    <AllTimeBadge rank={r.all_time_rank} pending={r.all_time_pending} />
                  </div>
                  {r.legs.length > 0 && (
                    <p className="mt-0.5 text-sm text-fg-muted">
                      {r.legs.map((l, i) => (
                        <span key={i}>
                          {i > 0 && ", "}
                          {l.athlete_id ? (
                            <Link href={`/athlete/${l.athlete_id}`} className="hover:text-link">
                              <RelayName name={l.name} />
                            </Link>
                          ) : (
                            <RelayName name={l.name} />
                          )}
                        </span>
                      ))}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}
