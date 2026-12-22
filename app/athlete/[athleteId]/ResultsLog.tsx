"use client";

import { useMemo, useState } from "react";
import Link from "@/components/ui/Link";
import { ChevronDown } from "lucide-react";
import type { LogMeet, LogRelay, LogRow, LogSeason, ResultsLog as Log, XcLogSeason } from "@/lib/data";
import Place from "@/components/ui/Place";
import XcSeason, { xcMeetCount } from "./XcLog";
import XcHonorChip from "@/components/XcHonorChip";
import type { ChampFinish } from "@/lib/championships";
import { buildHonors, HonorContext, useHonors } from "./honorContext";

// "Relays" in the event filter (RELAYS_FILTER in lib/data; not imported, so
// the client bundle doesn't pull in the data module)
const RELAYS = -1;
// "Cross Country" in the event filter
const XC = -2;

/** Newest first: a competitive year's outdoor, then indoor, then the cross
 *  country before them ("2026-o", "2026-i", "2026-x"). */
export const seasonOrder = (key: string) => {
  const [y, f] = key.split("-");
  return Number(y) * 3 + (f === "o" ? 2 : f === "i" ? 1 : 0);
};
import {
  formatMark,
  improvementLabel,
  markKind,
  type MarkKind,
} from "@/lib/format";
import Badge from "@/components/ui/Badge";
import AllTimeBadge from "@/components/AllTimeBadge";
import RelayName from "@/components/ui/RelayName";

const LIST_MARK_NOTE = "From the team records list; this meet isn't on TFRRS";

const dateLabel = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

/** How far short of the current PB: "0.21", "12 cm", "91 pts" off PB. */
const offLabel = (d: number, kind: MarkKind): string => {
  if (kind === "points") return `${Math.round(d)} pts off PB`;
  if (kind === "distance")
    return d < 1
      ? `${Math.round(d * 100)} cm off PB`
      : `${d.toFixed(2)} m off PB`;
  return `${formatMark(d, "time")} off PB`;
};

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

function Row({ r }: { r: LogRow }) {
  const kind = markKind(r.event_id);
  const mark = formatMark(r.mark, kind);
  const honor = useHonors().perf.get(r.performance_id);
  const hasExtras =
    !!honor ||
    r.all_time_rank != null ||
    r.pb ||
    r.sb ||
    r.qualifier != null ||
    r.other_rounds.length > 0;
  return (
    <li
      className={`log-row ${
        r.pb === "current" ? "feed-pb" : ""
      }`}
    >
      {/* phone (and the narrow md cards): event and mark on one line, badges
          under; lg: one row, with the gap to the PB on the right */}
      <span className="log-event">
        {r.event_name}
      </span>
      <span className="log-mark">
        {r.list ? (
          <span title={LIST_MARK_NOTE}>
            {mark}
            <span
              aria-hidden
              className="ml-0.5 align-super text-[0.6em] text-fg-subtle"
            >
              *
            </span>
          </span>
        ) : (
          <a
            href={r.result_link ?? undefined}
            target="_blank"
            rel="noopener noreferrer"
            className="link-mark"
          >
            {mark}
          </a>
        )}
      </span>
      <Place place={r.place} prelim={r.prelim} />
      {hasExtras && (
        <span className="log-extras">
          {honor && <XcHonorChip honor={honor} />}
          <AllTimeBadge rank={r.all_time_rank} pending={r.all_time_pending} />
          {r.pb && (
            <Badge
              kind="pb"
              past={r.pb === "past"}
              title={
                (r.pb === "current"
                  ? "Personal best: still their best"
                  : "Personal best at the time; since improved") +
                (r.pb_delta == null ? " (first time in this event)" : "")
              }
            />
          )}
          {r.pb && r.pb_delta != null && (
            <span
              className={`text-xs font-medium ${r.pb === "past" ? "text-fg-subtle" : "text-pb"}`}
            >
              {improvementLabel(r.pb_delta, kind)}
            </span>
          )}
          {r.sb && (
            <Badge
              kind="sb"
              past={r.sb === "past"}
              title={
                r.sb === "current"
                  ? "Season best: their best mark of the season"
                  : "Season best at the time; improved later that season"
              }
            />
          )}
          {r.qualifier && <Badge kind={r.qualifier} />}
          {r.other_rounds.length > 0 && (
            <span className="text-xs text-fg-subtle">
              also {r.other_rounds.map((m) => formatMark(m, kind)).join(", ")}
            </span>
          )}
        </span>
      )}
      {r.off_pb != null && (
        <span className="log-off">
          {offLabel(r.off_pb, kind)}
        </span>
      )}
    </li>
  );
}

const LEG = ["", "1st", "2nd", "3rd", "4th"];

/** One relay, from this athlete's side: the leg they ran and who with. */
function RelayRow({ r, meetKey }: { r: LogRelay; meetKey: string }) {
  const honor = useHonors().relay.get(`${meetKey}|${r.event}`);
  const detail = [r.leg > 0 && `${LEG[r.leg] ?? r.leg} leg`, r.team && `team ${r.team}`, r.round]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="log-row">
      <span className="log-event">
        {r.event}
      </span>
      <span className="log-mark">
        <a
          href={r.link}
          target="_blank"
          rel="noopener noreferrer"
          className="link-mark"
        >
          {formatMark(r.mark, "time")}
        </a>
      </span>
      <Place place={r.place} prelim={!!r.round && !/^f/i.test(r.round)} />
      <span className="log-extras lg:flex-1">
        {honor && <XcHonorChip honor={honor} />}
        <AllTimeBadge rank={r.all_time_rank} pending={r.all_time_pending} />
        <span className="text-xs text-fg-subtle">
          {detail}
          {r.teammates.length > 0 && (
            <>
              {detail && " · "}with{" "}
              {r.teammates.map((t, i) => (
                <span key={i}>
                  {i > 0 && ", "}
                  {t.athlete_id ? (
                    <Link
                      href={`/athlete/${t.athlete_id}`}
                      className="link-name"
                    >
                      <RelayName name={t.name} />
                    </Link>
                  ) : (
                    <RelayName name={t.name} />
                  )}
                </span>
              ))}
            </>
          )}
        </span>
      </span>
    </li>
  );
}

function Meet({ m }: { m: LogMeet }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-bg">
      <div className="flex flex-wrap items-baseline gap-x-2 border-b border-border bg-brand-wash px-4 py-2 text-sm">
        <span className="whitespace-nowrap text-fg-subtle">
          {dateLabel(m.date)}
        </span>
        {m.slug ? (
          <Link
            href={`/meet/${m.slug}`}
            className="font-medium text-fg hover:text-link hover:underline"
          >
            {m.name}
          </Link>
        ) : (
          <span className="font-medium text-fg">{m.name}</span>
        )}
        {m.champ && (
          <span className="rounded-sm bg-brand px-1.5 py-px text-2xs leading-5 font-semibold uppercase tracking-wide text-brand-fg">
            {m.champ} Championship
          </span>
        )}
        {m.banked && (
          <span
            title="Banked track"
            className="rounded-sm border border-border px-1 text-2xs font-semibold text-fg-subtle"
          >
            B
          </span>
        )}
      </div>
      <ul className="divide-y divide-border">
        {m.rows.map((r) => (
          <Row key={r.performance_id} r={r} />
        ))}
        {m.relays.map((r) => (
          <RelayRow key={r.key} r={r} meetKey={m.key} />
        ))}
      </ul>
    </div>
  );
}

function Season({ s, open }: { s: LogSeason; open: boolean }) {
  // A closed season's meets aren't drawn until it's first opened: a long
  // career's older seasons were most of the page's HTML, sent on every visit
  // to be hidden. The data is already on the page, so opening is instant.
  const [drawn, setDrawn] = useState(open);
  const summary = [
    plural(s.meets.length, "meet"),
    s.pb_count > 0 && plural(s.pb_count, "PB"),
    s.top10_count > 0 && plural(s.top10_count, "top-10 mark"),
  ].filter(Boolean);
  const hasList = s.meets.some((m) => m.rows.some((r) => r.list));
  return (
    <details
      open={open}
      onToggle={(e) => {
        if (e.currentTarget.open) setDrawn(true);
      }}
      className="group overflow-hidden rounded-card border border-border bg-bg"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 hover:bg-surface [&::-webkit-details-marker]:hidden">
        <span>
          <span className="font-semibold text-fg">{s.label}</span>
          <span className="block text-sm text-fg-subtle sm:ml-2 sm:inline">
            {summary.join(" · ")}
          </span>
        </span>
        <ChevronDown
          className="h-4 w-4 shrink-0 text-fg-muted transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      {/* a card per meet, so one meet's results don't run into the next;
          phone: stacked, md+: two across, newest first left to right */}
      {drawn && (
        <div className="space-y-2 border-t border-border bg-surface p-2 md:grid md:grid-cols-2 md:items-start md:gap-3 md:space-y-0 md:p-3">
          {s.meets.map((m) => (
            <Meet key={m.key} m={m} />
          ))}
        </div>
      )}
      {drawn && hasList && (
        <p className="border-t border-border px-4 py-2 text-xs text-fg-subtle">
          <span aria-hidden>*</span> {LIST_MARK_NOTE}.
        </p>
      )}
    </details>
  );
}

/** Keep only one event's rows, dropping meets and seasons left empty, and
 *  recount the season summaries. */
const onlyEvent = (seasons: LogSeason[], eventId: number): LogSeason[] =>
  seasons
    .map((s) => {
      const meets = s.meets
        .map((m) => ({
          ...m,
          rows: eventId === RELAYS ? [] : m.rows.filter((r) => r.event_id === eventId),
          relays: eventId === RELAYS ? m.relays : [],
        }))
        .filter((m) => m.rows.length + m.relays.length > 0);
      const rows = meets.flatMap((m) => m.rows);
      const relays = meets.flatMap((m) => m.relays);
      return {
        ...s,
        meets,
        pb_count: rows.filter((r) => r.pb).length,
        top10_count:
          rows.filter((r) => r.all_time_rank != null).length +
          relays.filter((r) => r.all_time_rank != null).length,
      };
    })
    .filter((s) => s.meets.length > 0);

type AnySeason = { track: LogSeason } | { xc: XcLogSeason };
const keyOf = (s: AnySeason) => ("xc" in s ? s.xc.key : s.track.key);

export default function ResultsLog({
  log,
  xc = [],
  finishes = [],
}: {
  log: Log;
  xc?: XcLogSeason[];
  finishes?: ChampFinish[];
}) {
  const honors = useMemo(() => buildHonors(finishes), [finishes]);
  const [event, setEvent] = useState<number | null>(null);
  const track = event == null ? log.seasons : event === XC ? [] : onlyEvent(log.seasons, event);
  const seasons: AnySeason[] = [
    ...track.map((t) => ({ track: t })),
    ...(event == null || event === XC ? xc.map((x) => ({ xc: x })) : []),
  ].sort((a, b) => seasonOrder(keyOf(b)) - seasonOrder(keyOf(a)));
  // what opens: the latest season of either sport (cross country in the
  // fall, then indoor once it starts)
  const openKey = seasons[0] ? keyOf(seasons[0]) : null;
  const meetCount =
    log.seasons.reduce((n, s) => n + s.meets.length, 0) + xc.reduce((n, s) => n + xcMeetCount(s), 0);
  const seasonCount = log.seasons.length + xc.length;
  const filters = [
    ...log.events,
    ...(xc.length ? [{ event_id: XC, event_name: "Cross Country", count: 0 }] : []),
  ];

  return (
    <HonorContext.Provider value={honors}>
    <section id="results" className="scroll-mt-[calc(104px+env(safe-area-inset-top))]">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="section-title">Results</h2>
        <span className="text-sm text-fg-subtle">
          {plural(meetCount, "meet")} · {plural(seasonCount, "season")}
        </span>
      </div>

      {filters.length > 1 && (
        <div
          className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
          role="group"
          aria-label="Show one event"
        >
          {[{ event_id: null, event_name: "All events" }, ...filters].map(
            (e) => (
              <button
                key={e.event_id ?? "all"}
                type="button"
                aria-pressed={event === e.event_id}
                onClick={() => setEvent(e.event_id)}
                className="chip shrink-0 whitespace-nowrap transition-colors hover:text-fg aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-brand-fg"
              >
                {e.event_name}
              </button>
            ),
          )}
        </div>
      )}

      <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-subtle">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <Badge kind="pb" /> <Badge kind="sb" /> still the best
        </span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <Badge kind="pb" past /> <Badge kind="sb" past /> best at the time
        </span>
      </p>

      <div className="space-y-3">
        {seasons.map((s) =>
          // remount on filter change: one event opens every season, "All"
          // goes back to just the latest one open
          "xc" in s ? (
            <XcSeason key={`${s.xc.key}-${event ?? "all"}`} s={s.xc} open={event != null || keyOf(s) === openKey} />
          ) : (
            <Season
              key={`${s.track.key}-${event ?? "all"}`}
              s={s.track}
              open={event != null || keyOf(s) === openKey}
            />
          )
        )}
      </div>
    </section>
    </HonorContext.Provider>
  );
}
