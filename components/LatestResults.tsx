import Link from "@/components/ui/Link";
import { CalendarClock } from "lucide-react";
import { allMeets, latestResults, relayResults, type FeedResult, type RelayResult } from "@/lib/data";
import { formatMark, markKind, ordinal } from "@/lib/format";
import Badge from "@/components/ui/Badge";
import AllTimeBadge from "@/components/AllTimeBadge";
import Place from "@/components/ui/Place";
import EmptyState from "@/components/ui/EmptyState";
import RelayName from "@/components/ui/RelayName";
import { xcLatestResults, type XcFeedMeet, type XcFeedRow } from "@/lib/xcHome";
import { formatXcTime, xcGap } from "@/lib/xc";
import XcHonorChip from "@/components/XcHonorChip";

// Each meet opens on its highlights: up to this many athletes, the most
// notable first (the weekend recap's scoring: records, titles, top-10 marks,
// qualifiers, PBs), so a big meet doesn't open on its sprinters just because
// they come first in event order. "Show all" goes to the meet page, which
// lists every result; the home page carries only the preview (the full lists
// were most of its size, and Vercel bills reads by the 8 KB).
const PREVIEW = 10;

const latestTrackDate = () => allMeets()[0]?.date ?? "";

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
// query, so a half-width column side by side gets two); see ResultRow.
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

  // Narrow (phones, the side-by-side columns): two lines on a 3-column grid,
  //   name · event · mark
  //   place + chips         PB <- under the mark, from its left edge
  // Wide: one line on the list's 4-column subgrid (the PB with the chips).
  return (
    <li
      className={`grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-x-3 gap-y-0.5 border-b border-border px-4 py-2.5 last:border-0 @xl:col-span-full @xl:grid-cols-subgrid @xl:gap-x-4 @xl:gap-y-0 ${
        r.is_personal_best ? "feed-pb" : ""
      }`}
    >
      <Link
        href={`/athlete/${r.athlete.athlete_id}`}
        className="min-w-0 truncate font-medium text-fg hover:text-link"
      >
        {name}
      </Link>

      <span className="whitespace-nowrap text-sm text-fg-muted @xl:text-right">{r.event_name}</span>

      <span className="font-mono tabular-nums text-fg @xl:text-right">{markEl}</span>

      <span className="col-span-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 @xl:col-span-1 @xl:flex-nowrap">
        {badges}
        <span className="hidden @xl:inline">{pbCtx}</span>
      </span>

      <span className="text-xs @xl:hidden">{pbCtx}</span>
    </li>
  );
}

/** A cross country runner, on the same grid as ResultRow. */
function XcRow({ r }: { r: XcFeedRow }) {
  const ref = r.ref ? (
    <span className="whitespace-nowrap text-xs text-fg-subtle">
      {r.ref.label} {formatXcTime(r.ref.mark)}
    </span>
  ) : null;
  // the race heading gives the distance, so a row is name | time, the chips
  // under; a chip and its gain stay together when the chips wrap
  return (
    <li
      className={`grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 border-b border-border px-4 py-2.5 last:border-0 @xl:col-span-full @xl:grid-cols-subgrid @xl:gap-x-4 @xl:gap-y-0 ${
        r.pb ? "feed-pb" : ""
      }`}
    >
      <Link href={`/athlete/${r.athlete_id}`} className="min-w-0 truncate font-medium text-fg hover:text-link">
        {r.name}
      </Link>
      <span className="text-right font-mono tabular-nums text-fg">
        <a
          href={r.link}
          target="_blank"
          rel="noopener noreferrer"
          className="text-fg no-underline hover:text-brand-ink hover:underline"
        >
          {formatXcTime(r.mark)}
        </a>
      </span>
      <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <Place place={r.place} />
        {r.honor && <XcHonorChip honor={r.honor} />}
        <AllTimeBadge rank={r.rank} pending={false} />
        {r.pb && (
          <span className="inline-flex items-baseline gap-2 whitespace-nowrap">
            <Badge kind="pb" />
            {r.pb_delta != null && <span className="text-xs font-medium text-pb">−{xcGap(r.pb_delta)}</span>}
          </span>
        )}
        {r.sb && <Badge kind="sb" />}
        {r.cb && (
          <span className="inline-flex items-baseline gap-2 whitespace-nowrap">
            <Badge kind="cb" />
            {r.cb_delta != null && <span className="text-xs font-medium text-cb">−{xcGap(r.cb_delta)}</span>}
          </span>
        )}
      </span>
      <span className="text-right @xl:text-left">{ref}</span>
    </li>
  );
}

/** A cross country meet: each race's team place, then its first runners. */
function XcGroup({ g }: { g: XcFeedMeet }) {
  const total = g.races.reduce((n, r) => n + r.runners, 0);
  const shown = g.races.reduce((n, r) => n + r.preview.length, 0);
  return (
    <div className="@container min-w-0">
      <h3 className="mb-2 flex flex-wrap items-baseline gap-x-2 text-xs font-semibold uppercase tracking-wide text-fg-subtle">
        <span>{dateLabel(g.date)}</span>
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
      <div className="space-y-3">
        {g.races.map((race) => (
          <div key={race.name}>
            <p className="mb-1 text-sm text-fg-muted">
              <span className="font-medium text-fg">{race.name}</span>
              {race.place != null ? (
                <>
                  {" · "}team {ordinal(race.place)} of {race.teams}
                  {race.score != null && ` · ${race.score} pts`}
                </>
              ) : (
                race.runners > 1 && " · not scored as a team"
              )}
            </p>
            <ul className={LIST}>
              {race.preview.map((r) => (
                <XcRow key={r.result_id} r={r} />
              ))}
            </ul>
          </div>
        ))}
      </div>
      {total > shown && (
        <Link
          href={`/meet/${g.meet.slug}`}
          className="mt-2 inline-flex min-h-6 items-center text-sm text-link hover:underline"
        >
          Show all {total} Stevens runners →
        </Link>
      )}
    </div>
  );
}

export default function LatestResults() {
  // the two newest meets of either sport: cross country in the fall, until
  // indoor track starts (then one of each for a weekend or two)
  const xc = xcLatestResults(2);
  const trackMeets = 2 - xc.filter((m) => m.date >= latestTrackDate()).length;
  const xcShown = xc.slice(0, 2 - trackMeets);
  const results = trackMeets > 0 ? latestResults(trackMeets) : [];

  if (results.length === 0 && xcShown.length === 0) {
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

  // newest first: XC meets ahead of the track ones when they're newer
  const xcFirst = xcShown.filter((m) => !groups[0] || m.date >= groups[0].last);
  const xcAfter = xcShown.filter((m) => !xcFirst.includes(m));

  return (
    <>
    {/* the badges, for fans who don't know them */}
    <p className="-mt-2 mb-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-fg-muted">
      <span className="inline-flex items-center gap-1.5">
        <Badge kind="pb" /> Personal best
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Badge kind="sb" /> Season best
      </span>
      {xcShown.length > 0 && (
        <span className="inline-flex items-center gap-1.5">
          <Badge kind="cb" /> Course best: faster than their earlier runs there
        </span>
      )}
      <span className="text-fg-subtle">As of that meet</span>
    </p>
    <div className={groups.length + xcShown.length > 1 ? "grid gap-x-6 gap-y-8 lg:grid-cols-2" : ""}>
      {xcFirst.map((g) => (
        <XcGroup key={g.meet.slug} g={g} />
      ))}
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

          <ul className={LIST}>
            {g.preview.map((r) => (
              <ResultRow key={r.performance_id} r={r} />
            ))}
          </ul>
          {g.items.length > g.preview.length && (
            <Link
              href={`/meet/${g.meet.slug}`}
              className="mt-2 inline-flex min-h-6 items-center text-sm text-link hover:underline"
            >
              Show all {g.items.length} results →
            </Link>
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
      {xcAfter.map((g) => (
        <XcGroup key={g.meet.slug} g={g} />
      ))}
    </div>
    </>
  );
}
