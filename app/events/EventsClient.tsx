"use client";

import Link from "@/components/ui/Link";
import React, { useEffect, useMemo, useState } from "react";
import type {
  BestCell,
  LeaderboardRow,
  QualifyingStandard,
  Season,
} from "@/lib/data";
import { CalendarOff, TrendingUp } from "lucide-react";
import { formatMark, markKind, type MarkKind } from "@/lib/format";
import { formatXcTime } from "@/lib/xc";
import PageHeader from "@/components/ui/PageHeader";
import EmptyState from "@/components/ui/EmptyState";
import { unpackEventsPage, type EventsPageData } from "@/lib/eventsPageData";
import { profileName } from "@/lib/athlete";

type SexFilter = "" | "m" | "f";
type SortKey = "rank" | "name";
type Scope = "season" | "alltime";
// the page's seasons: the track halves, and cross country (event_season "XC",
// its marks in the rows' outdoor fields: lib/data/lists.ts xcLeaderboard)
type PageSeason = Season | "xc";

const num = (c: BestCell) => (c ? Number(c.mark) : null);

const clears = (mark: number, standard: number, higherIsBetter: boolean) =>
  higherIsBetter ? mark >= standard : mark <= standard;

// true once the viewport is at least `px` wide (SSR-safe: starts false)
function useMinWidth(px: number) {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(min-width:${px}px)`);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [px]);
  return matches;
}

// --- small building blocks --------------------------------------------------

function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const MarkStat = ({
  label,
  cell,
  kind,
  muted,
  className = "",
  xc = false,
}: {
  label?: string;
  cell: BestCell;
  kind: MarkKind;
  muted?: boolean;
  className?: string;
  xc?: boolean; // a cross country time, to the tenth
}) => (
  <span
    className={`relative font-mono text-sm tabular-nums ${muted ? "text-fg-muted" : "text-fg"} ${className}`}
  >
    {label && <span className="font-sans text-xs text-fg-subtle">{label} </span>}
    {cell?.result_link ? (
      <a
        href={cell.result_link}
        target="_blank"
        rel="noopener noreferrer"
        className="hover:underline"
      >
        {xc ? formatXcTime(cell.mark) : formatMark(cell.mark, kind)}
      </a>
    ) : cell ? (
      xc ? formatXcTime(cell.mark) : formatMark(cell.mark, kind)
    ) : (
      "—"
    )}
    {/* hangs just past the mark so right-aligned marks still line up */}
    {cell?.banked && (
      <span
        title="Banked track"
        aria-label="banked track"
        className="absolute left-full top-0 ml-0.5 font-sans text-2xs leading-5 font-bold text-fg-subtle"
      >
        B
      </span>
    )}
  </span>
);

const CutLine = ({ label, tone }: { label: string; tone: "mac" | "aartfc" }) => (
  <li aria-hidden className="flex items-center gap-2 px-2 py-1">
    <span className={`h-px flex-1 ${tone === "aartfc" ? "bg-aartfc" : "bg-mac"}`} />
    <span
      className={`text-2xs font-bold uppercase tracking-wide ${
        tone === "aartfc" ? "text-aartfc" : "text-mac"
      }`}
    >
      {label} cut
    </span>
    <span className={`h-px flex-1 ${tone === "aartfc" ? "bg-aartfc" : "bg-mac"}`} />
  </li>
);

// --- page -----------------------------------------------------------------

const EventsClient = ({
  data,
  standards,
  defaultSeason,
}: {
  data: EventsPageData;
  standards: QualifyingStandard[];
  defaultSeason: PageSeason;
}) => {
  const events = useMemo(() => unpackEventsPage(data), [data]);
  const [season, setSeason] = useState<PageSeason>(defaultSeason);
  const xc = season === "xc";
  const [scope, setScope] = useState<Scope>("season");
  const [sex, setSex] = useState<SexFilter>("");
  const [sort, setSort] = useState<SortKey>("rank");

  // event_id -> season -> gender -> standard
  const stdMap = useMemo(() => {
    const m = new Map<number, Map<string, Record<string, QualifyingStandard>>>();
    for (const s of standards) {
      if (!m.has(s.event_id)) m.set(s.event_id, new Map());
      const bySeason = m.get(s.event_id)!;
      if (!bySeason.has(s.season)) bySeason.set(s.season, {});
      bySeason.get(s.season)![s.gender] = s;
    }
    return m;
  }, [standards]);

  const standardFor = (eventId: number, s: string, g: string): QualifyingStandard | null =>
    stdMap.get(eventId)?.get(s)?.[g] ?? null;

  // the mark to rank / headline by: this-season best or personal best, for the
  // chosen season half. Relays / mixed lists aren't in play here.
  const bestOf = (r: LeaderboardRow): BestCell => {
    if (season === "indoor")
      return scope === "season" ? r.indoor_season_best : r.indoor_best;
    return scope === "season" ? r.outdoor_season_best : r.outdoor_best;
  };

  // an event shows only if someone has a mark to rank under the current filters
  const hasRow = (r: LeaderboardRow) => (sex === "" || r.sex === sex) && bestOf(r) != null;

  const visibleEvents = events
    .filter((e) => {
      if (xc !== (e.event_season === "XC")) return false;
      if (season === "indoor" && e.event_season === "Outdoor") return false;
      if (season === "outdoor" && e.event_season === "Indoor") return false;
      return e.rows.some(hasRow);
    })
    // a cross country distance both teams race (the 5K) gets a card per
    // team, men's first, rather than one list ranking them together
    .flatMap((e) => {
      if (!xc) return [e];
      const sexes = (["m", "f"] as const).filter((g) => e.rows.some((r) => r.sex === g && hasRow(r)));
      if (sexes.length < 2) return [e];
      return sexes.map((g) => ({
        ...e,
        event_id: e.event_id * 10 - (g === "m" ? 1 : 2), // its own anchor and key
        event_name: `${g === "m" ? "Men's" : "Women's"} ${e.event_name}`,
        rows: e.rows.filter((r) => r.sex === g),
      }));
    });

  const scrollTo = (id: number) => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document
      .getElementById(`ev-${id}`)
      ?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  // Deal events alternately into two columns on wide screens so reading order is
  // across-then-down (60 · 200 / 400 · 800 …), not down-one-column-then-the-next.
  const twoCol = useMinWidth(1080);
  const columns = twoCol
    ? [
        visibleEvents.filter((_, i) => i % 2 === 0),
        visibleEvents.filter((_, i) => i % 2 === 1),
      ]
    : [visibleEvents];

  return (
    <div>
      <PageHeader title="Events">
        <Segmented
          label="Season"
          value={season}
          onChange={setSeason}
          options={[
            { value: "xc", label: "XC" },
            { value: "indoor", label: "Indoor" },
            { value: "outdoor", label: "Outdoor" },
          ]}
        />
        <Segmented
          label="Range"
          value={scope}
          onChange={setScope}
          options={[
            { value: "season", label: "This season" },
            { value: "alltime", label: "Personal bests" },
          ]}
        />
        <Segmented
          label="Gender"
          value={sex}
          onChange={setSex}
          options={[
            { value: "", label: "All" },
            { value: "m", label: "Men" },
            { value: "f", label: "Women" },
          ]}
        />
        <Segmented
          label="Sort"
          value={sort}
          onChange={setSort}
          options={[
            { value: "rank", label: "By rank" },
            { value: "name", label: "A–Z" },
          ]}
        />
      </PageHeader>

      <p className="-mt-3 mb-6 text-sm">
        <Link
          href="/events/progression"
          className="inline-flex items-center gap-1.5 text-link hover:underline"
        >
          <TrendingUp className="h-4 w-4" aria-hidden />
          See the team&apos;s best by year, event by event →
        </Link>
      </p>

      {visibleEvents.length === 0 ? (
        <EmptyState
          icon={CalendarOff}
          title={
            scope === "season"
              ? "No marks this season for this split yet"
              : "Nothing here for this split"
          }
        >
          {scope === "season"
            ? "Try Personal bests, or switch season / gender above."
            : "Try a different season or gender."}
        </EmptyState>
      ) : (
        <>
      {/* jump-to-event bar — sticks just under the app header */}
      <nav
        aria-label="Jump to event"
        className="sticky top-[calc(87px+env(safe-area-inset-top))] z-30 -mx-4 mb-6 flex gap-1.5 overflow-x-auto border-y border-border bg-bg px-4 py-2 sm:mx-0 sm:rounded-lg sm:border"
      >
        {visibleEvents.map((e) => (
          <button
            key={e.event_id}
            type="button"
            onClick={() => scrollTo(e.event_id)}
            className="chip shrink-0 whitespace-nowrap transition-transform hover:border-link hover:text-fg active:scale-95"
          >
            {e.event_name}
          </button>
        ))}
      </nav>

      {/* one column on narrow screens; two interleaved columns on wide ones */}
      <div
        className={
          twoCol ? "mx-auto flex max-w-[1120px] items-start gap-6" : "mx-auto max-w-lg"
        }
      >
        {columns.map((col, ci) => (
          <div key={ci} className="min-w-0 flex-1 space-y-5">
            {col.map((event) => {
          const kind = markKind(event.event_id);
          const hib = event.higher_is_better;

          const rows = event.rows
            .filter(hasRow)
            .sort((a, b) => {
              if (sort === "name")
                return (
                  a.last_name.localeCompare(b.last_name) ||
                  a.first_name.localeCompare(b.first_name)
                );
              return hib
                ? num(bestOf(b))! - num(bestOf(a))!
                : num(bestOf(a))! - num(bestOf(b))!;
            });

          // A cut line only makes sense ranked and against one gender's standard.
          const std = sex !== "" ? standardFor(event.event_id, season, sex) : null;
          const aartfc = std?.aartfc_qualifying_standard ?? null;
          const mac = std?.mac_qualifying_standard ?? null;
          const notContested = std != null && aartfc == null && mac == null;
          // Indoor races with a separate banked standard: a banked mark has to
          // beat the banked standard, a flat mark the flat one.
          const indoor = season === "indoor";
          const aartfcB = indoor ? std?.aartfc_banked_standard ?? null : null;
          const macB = indoor ? std?.mac_banked_standard ?? null : null;

          // The mark that meets a standard (flat, or banked vs. its own
          // standard), or null. Without a banked standard it's just the best.
          const qualifyingMark = (
            r: LeaderboardRow,
            flatStd: number | null,
            bankedStd: number | null
          ): BestCell => {
            if (flatStd == null) return null;
            const meets = (c: BestCell) =>
              !!c &&
              clears(Number(c.mark), c.banked && bankedStd != null ? bankedStd : flatStd, hib);
            const best = bestOf(r);
            if (meets(best)) return best; // the displayed mark explains it
            const sp = r.indoor_split;
            if (bankedStd == null || !sp) return null;
            const f = scope === "season" ? sp.season_flat : sp.flat;
            const b = scope === "season" ? sp.season_banked : sp.banked;
            return meets(f) ? f : meets(b) ? b : null;
          };
          const qualAartfc = (r: LeaderboardRow) =>
            qualifyingMark(r, aartfc != null ? Number(aartfc) : null, aartfcB);
          const qualMac = (r: LeaderboardRow) =>
            qualifyingMark(r, mac != null ? Number(mac) : null, macB);

          // Cut line under the last qualifier, but only when the qualifiers
          // are exactly the top of the list. With banked/flat standards a
          // faster banked mark can miss while a slower flat one clears; no
          // single line is true then, and the name colors carry it alone.
          const cutAfter = (q: (r: LeaderboardRow) => BestCell): number => {
            if (sort !== "rank") return -1;
            const ok = rows.map((r) => q(r) != null);
            const last = ok.lastIndexOf(true);
            if (last < 0 || last === rows.length - 1) return -1; // none / no dangling line
            return ok.slice(0, last + 1).every(Boolean) ? last : -1;
          };
          const aartfcIdx = aartfc != null ? cutAfter(qualAartfc) : -1;
          const macIdx = mac != null ? cutAfter(qualMac) : -1;

          const nameClass = (r: LeaderboardRow): string => {
            if (qualAartfc(r)) return "text-aartfc";
            if (qualMac(r)) return "text-mac";
            return "";
          };
          const sameMark = (a: BestCell, b: BestCell) =>
            !!a && !!b && a.mark === b.mark && a.date === b.date;

          return (
            <section
              key={event.event_id}
              id={`ev-${event.event_id}`}
              className="scroll-mt-[calc(144px+env(safe-area-inset-top))]"
            >
              <div className="card p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <h2 className="section-title text-brand-ink">{event.event_name}</h2>
                  <span className="text-xs uppercase tracking-wide text-fg-subtle">
                    {xc ? "Cross Country" : season === "indoor" ? "Indoor" : "Outdoor"}
                    {" · "}
                    {scope === "season" ? "this season" : "personal bests"}
                  </span>
                </div>

                {std && (
                  <p className="mb-3 text-sm text-fg-muted">
                    {notContested ? (
                      <em>Not contested at MAC / AARTFC ({season}).</em>
                    ) : (
                      <>
                        Qualifying:{" "}
                        {mac != null && (
                          <span className="font-medium text-mac">
                            MAC {formatMark(mac, kind)}
                            {macB != null && <> flat / {formatMark(macB, kind)} banked</>}
                          </span>
                        )}
                        {mac != null && aartfc != null && " · "}
                        {aartfc != null && (
                          <span className="font-medium text-aartfc">
                            AARTFC {formatMark(aartfc, kind)}
                            {aartfcB != null && (
                              <> flat / {formatMark(aartfcB, kind)} banked</>
                            )}
                          </span>
                        )}
                      </>
                    )}
                  </p>
                )}

                {rows.length === 0 ? (
                  <p className="py-1 text-sm text-fg-muted">No marks yet.</p>
                ) : (
                  <ol className="-mx-2">
                    {rows.map((row, idx) => {
                      const best = bestOf(row);
                      const qual = qualAartfc(row) ?? qualMac(row);
                      // e.g. best is a banked 2:01.50 that misses the banked
                      // standard, but a flat 2:02.90 clears the flat one
                      const showQual = qual != null && !sameMark(qual, best);
                      const tr = season === "indoor" ? row.rank_indoor : row.rank_outdoor;
                      return (
                        <React.Fragment key={row.athlete_id}>
                          <li className="grid grid-cols-[1.5rem_1fr] items-baseline gap-x-2 gap-y-1 rounded-md px-2 py-1.5 odd:bg-surface sm:grid-cols-[1.5rem_13rem_1fr] sm:gap-x-3">
                            <span className="text-right text-sm tabular-nums text-fg-subtle">
                              {sort === "rank" ? idx + 1 : ""}
                            </span>
                            <a
                              href={`/athlete/${row.athlete_id}`}
                              title={`${row.first_name} ${row.last_name}`}
                              className={`truncate font-medium hover:text-link ${nameClass(row)}`}
                            >
                              {profileName(row)}
                            </a>
                            {/* marks group — indented under the name on mobile,
                                its own column on desktop. The primary mark has a
                                fixed width so every row's mark aligns. */}
                            <div className="col-start-2 flex items-baseline gap-x-3 whitespace-nowrap sm:col-start-3">
                              <MarkStat
                                cell={best}
                                kind={kind}
                                xc={xc}
                                className="inline-block w-18 shrink-0 text-right"
                              />
                              {showQual && (
                                <MarkStat
                                  label={qual.banked ? "Banked" : "Flat"}
                                  cell={qual}
                                  kind={kind}
                                  muted
                                />
                              )}
                              {best &&
                                row.personal_best &&
                                (xc
                                  ? row.personal_best.mark !== best.mark
                                  : formatMark(row.personal_best.mark, kind) !==
                                    formatMark(best.mark, kind)) && (
                                  <MarkStat
                                    label="PB"
                                    cell={row.personal_best}
                                    kind={kind}
                                    xc={xc}
                                    muted
                                  />
                                )}
                              {tr != null && (
                                <span
                                  title={`#${tr} on the all-time team list`}
                                  className={`font-mono text-sm ${
                                    tr === 1 ? "font-semibold text-brand-ink" : "text-fg-subtle"
                                  }`}
                                >
                                  #{tr}
                                </span>
                              )}
                            </div>
                          </li>
                          {idx === aartfcIdx && idx !== macIdx && (
                            <CutLine
                              tone="aartfc"
                              label={
                                aartfcB != null
                                  ? "AARTFC"
                                  : `AARTFC ${formatMark(Number(aartfc), kind)}`
                              }
                            />
                          )}
                          {idx === macIdx && (
                            <CutLine
                              tone="mac"
                              label={macB != null ? "MAC" : `MAC ${formatMark(Number(mac), kind)}`}
                            />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </ol>
                )}
              </div>
            </section>
          );
            })}
          </div>
        ))}
      </div>
        </>
      )}
    </div>
  );
};

export default EventsClient;
