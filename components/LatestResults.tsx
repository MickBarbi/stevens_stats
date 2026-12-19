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

// A day's results show this many rows; the rest wait behind "Show N more"
// (a big meet is 100+ rows, and the recap card above already sums it up).
const FIRST_ROWS = 12;

const dateLabel = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

type MeetRef = { name: string; slug: string };

type Group = {
  date: string;
  items: FeedResult[];
  // when every result that day is from one meet, name it once at the date
  // header; when the day spans two or more, name it on each row instead
  soloMeet: MeetRef | null;
  perRowMeet: boolean;
  relays: RelayResult[];
};

/** "Men's 4x400 Relay · B · Finals" */
const relayLabel = (r: RelayResult) =>
  [`${r.gender === "m" ? "Men's" : "Women's"} ${r.event}`, r.team, r.round]
    .filter(Boolean)
    .join(" · ");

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

  const groups: Group[] = [];
  for (const r of results) {
    const last = groups[groups.length - 1];
    if (last && last.date === r.date) last.items.push(r);
    else groups.push({ date: r.date, items: [r], soloMeet: null, perRowMeet: false, relays: [] });
  }
  // the same meets' relays, under each day's individual results
  const relays = relayResults();
  for (const g of groups) {
    const bySlug = new Map<string, MeetRef>();
    for (const it of g.items) if (it.meet) bySlug.set(it.meet.slug, it.meet);
    if (bySlug.size === 1) g.soloMeet = [...bySlug.values()][0];
    else if (bySlug.size >= 2) g.perRowMeet = true;
    g.relays = relays.filter((r) => r.date === g.date && r.meet_slug && bySlug.has(r.meet_slug));
  }

  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <div key={g.date}>
          <h3 className="mb-2 flex flex-wrap items-baseline gap-x-2 text-xs font-semibold uppercase tracking-wide text-fg-subtle">
            <span>{dateLabel(g.date)}</span>
            {g.soloMeet && (
              <>
                <span aria-hidden className="opacity-60">
                  ·
                </span>
                <Link
                  href={`/meet/${g.soloMeet.slug}`}
                  className="font-medium normal-case text-fg-muted hover:text-brand-ink hover:underline"
                >
                  {g.soloMeet.name}
                </Link>
              </>
            )}
          </h3>

          <ShowMore hidden={Math.max(0, g.items.length - FIRST_ROWS)}>
          <ul className="overflow-hidden rounded-card border border-border bg-surface-raised sm:grid sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
            {g.items.map((r, i) => {
              const kind = markKind(r.event_id);
              const name = `${
                r.athlete.nickname ? r.athlete.nickname : r.athlete.first_name
              } ${r.athlete.last_name}`;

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
                  <span className="text-xs text-fg-subtle">
                    PB {formatMark(r.pb_mark, kind)}
                  </span>
                ) : null;

              const meetEl =
                g.perRowMeet && r.meet ? (
                  <Link
                    href={`/meet/${r.meet.slug}`}
                    className="text-xs text-fg-subtle hover:text-brand-ink hover:underline"
                  >
                    {r.meet.name}
                  </Link>
                ) : null;

              return (
                <li
                  key={r.performance_id}
                  className={`flex flex-col gap-0.5 border-b border-border px-4 py-2.5 last:border-0 sm:col-span-full sm:grid sm:grid-cols-subgrid sm:items-baseline sm:gap-x-4 sm:gap-y-0 ${
                    r.is_personal_best ? "feed-pb" : ""
                  } ${i >= FIRST_ROWS ? "show-more-extra" : ""} ${
                    i === FIRST_ROWS - 1 && g.items.length > FIRST_ROWS ? "show-more-last" : ""
                  }`}
                >
                  {/* line 1 (mobile) / the whole row (desktop, via `contents`) */}
                  <div className="flex items-baseline justify-between gap-3 sm:contents">
                    <Link
                      href={`/athlete/${r.athlete.athlete_id}`}
                      className="min-w-0 truncate font-medium text-fg hover:text-link"
                    >
                      {name}
                    </Link>

                    <span className="hidden whitespace-nowrap text-right text-sm text-fg-muted sm:block">
                      {r.event_name}
                    </span>

                    <span className="shrink-0 font-mono tabular-nums text-fg sm:text-right">
                      {markEl}
                    </span>

                    <span className="hidden items-baseline gap-2 sm:flex">
                      {badges}
                      {pbCtx}
                      {meetEl}
                    </span>
                  </div>

                  {/* line 2 (mobile only): event · meet · badges · PB */}
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm text-fg-muted sm:hidden">
                    <span>{r.event_name}</span>
                    {meetEl && (
                      <>
                        <span aria-hidden className="opacity-60">
                          ·
                        </span>
                        {meetEl}
                      </>
                    )}
                    {badges}
                    {pbCtx}
                  </div>
                </li>
              );
            })}
          </ul>
          </ShowMore>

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
