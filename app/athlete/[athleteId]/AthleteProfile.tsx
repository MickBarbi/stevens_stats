"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "@/components/ui/Link";
import {
  Medal,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LineChart,
  ArrowLeftRight,
  Trophy,
  Star,
  Award as AwardIcon,
} from "lucide-react";
import type { Award } from "@/lib/championships";
import AthletePicker from "../AthletePicker";
import { alumniLabel, isFormerAthlete, type EventRankMap } from "@/lib/athlete";
import { clubRecordsFor, surfaceLabel } from "@/lib/clubRecords";
import { genderSlug, recordsHref } from "@/lib/recordsPath";
import type {
  Athlete,
  PickerAthlete,
  ProgressionPerformance,
  RelayBest,
  XcBestTile,
} from "@/lib/data";
import { formatXcTime, xcDistanceName, xcMeetUrl } from "@/lib/xc";
import { unpackAthletePage, type AthletePageData } from "@/lib/athletePageData";
import { formatMark, markKind, shortEventName } from "@/lib/format";
import Badge from "@/components/ui/Badge";
import Card from "@/components/ui/Card";
import AthletePhoto from "@/components/ui/AthletePhoto";
import ShareButton from "@/components/ui/ShareButton";
import JumpLink from "@/components/ui/JumpLink";
import EmptyState from "@/components/ui/EmptyState";
import ResultsLog, { seasonOrder } from "./ResultsLog";
import Championships from "./Championships";

// Recharts is the single biggest chunk of this page's JS and doesn't
// tree-shake well — load it only once the rest of the profile has rendered,
// instead of blocking on it up front.
const EventCharts = dynamic(() => import("./EventCharts"), {
  loading: () => (
    <div className="grid gap-x-8 gap-y-8 lg:grid-cols-2" aria-hidden>
      {[0, 1].map((i) => (
        <div key={i} className="h-[254px] animate-pulse rounded-card bg-surface" />
      ))}
    </div>
  ),
});

const pickerLabel = (a: PickerAthlete) =>
  `${a.nickname ? a.nickname : a.first_name} ${a.last_name}`;

type Perf = ProgressionPerformance;

// Marks added from the top-10 list (performance.source === "list") have no
// TFRRS result page: shown unlinked with an asterisk and a footnote.
const LIST_MARK_NOTE = "From the team records list; this meet isn't on TFRRS";
const ListMarker = () => (
  <span aria-hidden="true" className="ml-0.5 align-super text-[0.6em] text-fg-subtle">
    *
  </span>
);

const YEAR_LABEL: Record<number, string> = {
  1: "First-Year",
  2: "Sophomore",
  3: "Junior",
  4: "Senior",
  5: "Grad Student",
  6: "Grad Student",
};

type Specialty = { event_id: number; event_name: string; count: number; rank: number | null };

// The events an athlete is known for: those they hold a team ranking in first
// (best rank wins), then their most-competed events.
const deriveSpecialties = (prog: Perf[], ranks: EventRankMap): Specialty[] => {
  const byEvent = new Map<number, { name: string; count: number }>();
  for (const p of prog) {
    const e = byEvent.get(p.event_id);
    if (e) e.count += 1;
    else byEvent.set(p.event_id, { name: p.event_name, count: 1 });
  }
  const specs: Specialty[] = [];
  for (const [event_id, e] of byEvent) {
    const r = ranks[event_id];
    const evRanks = [r?.indoor, r?.outdoor].filter((x): x is number => x != null);
    specs.push({
      event_id,
      event_name: e.name,
      count: e.count,
      rank: evRanks.length ? Math.min(...evRanks) : null,
    });
  }
  specs.sort(bySpecialty);
  return specs;
};

/** Ranked first (best rank, then most raced), then the most raced. */
const bySpecialty = (
  a: { rank: number | null; count: number },
  b: { rank: number | null; count: number }
): number => {
  if (a.rank != null && b.rank != null) return a.rank - b.rank || b.count - a.count;
  if (a.rank != null) return -1;
  if (b.rank != null) return 1;
  return b.count - a.count;
};

type Chip = { key: string; label: string; rank: number | null; count: number };

// Keep only the results that were a best-to-date, so the line only ever moves
// in the improving direction (down for races, up for jumps/throws/multis).
const bestProgression = (sortedAsc: Perf[], higherIsBetter: boolean): Perf[] => {
  const out: Perf[] = [];
  let best = higherIsBetter ? -Infinity : Infinity;
  for (const p of sortedAsc) {
    const m = Number(p.mark);
    if (higherIsBetter ? m > best : m < best) {
      best = m;
      out.push({ ...p, mark: m });
    }
  }
  return out;
};

/** Tiny inline trend line — a mini of the full progression chart below, so it
 *  reads the same way: the raw mark on the y-axis. Running times trend down as
 *  they improve, jumps/throws trend up. */
const Sparkline = ({ points }: { points: number[] }) => {
  if (points.length < 2) return null;
  const w = 76;
  const h = 24;
  const pad = 3;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const x = (i: number) => pad + (i / (points.length - 1)) * (w - 2 * pad);
  // larger value sits higher, matching a standard numeric y-axis
  const y = (v: number) => pad + (1 - (v - min) / span) * (h - 2 * pad);
  const last = points.length - 1;
  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="shrink-0 text-(--chart-line)"
      aria-hidden
    >
      <polyline
        points={points.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={x(last)} cy={y(points[last])} r="2" fill="currentColor" />
    </svg>
  );
};


type BestsRow = {
  event_id: number;
  event_name: string;
  indoor_season_best: Perf | null;
  outdoor_season_best: Perf | null;
  indoor_overall_best: Perf | null;
  outdoor_overall_best: Perf | null;
  collegiate_best: Perf | null;
  personal_best: Perf | null;
};

const buildBests = (progression: Perf[]): BestsRow[] => {
  const byEvent = new Map<number, BestsRow>();
  for (const p of progression) {
    let row = byEvent.get(p.event_id);
    if (!row) {
      row = {
        event_id: p.event_id,
        event_name: p.event_name,
        indoor_season_best: null,
        outdoor_season_best: null,
        indoor_overall_best: null,
        outdoor_overall_best: null,
        collegiate_best: null,
        personal_best: null,
      };
      byEvent.set(p.event_id, row);
    }
    const indoor = p.season === "i";
    if (p.is_season_best) row[indoor ? "indoor_season_best" : "outdoor_season_best"] = p;
    if (p.is_overall_best) row[indoor ? "indoor_overall_best" : "outdoor_overall_best"] = p;
    if (p.is_collegiate_best) row.collegiate_best = p;
    if (p.is_personal_best) row.personal_best = p;
  }
  return Array.from(byEvent.values())
    .filter((r) => r.personal_best !== null)
    .sort((a, b) => a.event_id - b.event_id);
};

/** A relay's tile in Bests: the fastest team the athlete ran on, and its
 *  all-time place indoors / outdoors, like an individual event's tile. */
const RelayTile = ({ b }: { b: RelayBest }) => {
  const time = (mark: number, link: string | null, big = false) => {
    const text = formatMark(mark, "time");
    const cls = big
      ? "font-mono text-2xl font-semibold tabular-nums text-fg"
      : "text-fg";
    return link ? (
      <a href={link} target="_blank" rel="noopener noreferrer" className={`${cls} hover:text-link`}>
        {text}
      </a>
    ) : (
      <span className={cls} title="From the team records list">
        {text}
        <ListMarker />
      </span>
    );
  };
  const listOnly = b.seasons.some((s) => s.link == null);
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-fg">{b.event}</h3>
        {b.seasons.some((s) => s.rank === 1) && <Badge kind="sr" />}
      </div>
      <div className="mt-1">{time(b.mark, b.link, true)}</div>
      <p className="mt-0.5 text-xs uppercase tracking-wide text-fg-subtle">Relay best</p>
      <dl className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
        {b.seasons.map((s) => (
          <div key={s.season} className="flex items-baseline justify-between gap-3">
            <dt className="text-fg-muted">{s.season === "indoor" ? "Indoor" : "Outdoor"}</dt>
            <dd className="flex items-baseline gap-2 font-mono tabular-nums">
              {time(s.mark, s.link)}
              {s.rank != null && (
                <span
                  className={s.rank === 1 ? "font-semibold text-brand-ink" : "text-fg-subtle"}
                  title={`All-time #${s.rank}${s.pending ? " (not on the official list yet)" : ""}`}
                >
                  #{s.rank}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {listOnly && (
        <p className="mt-3 text-xs text-fg-subtle">
          <span aria-hidden="true">*</span> From the team records list;
          this relay isn&apos;t on TFRRS.
        </p>
      )}
    </Card>
  );
};

const XC_COURSES_SHOWN = 5;

/** A cross country distance's tile in Bests: the PB, its all-time place, and
 *  the best time on each course raced at that distance with its place on
 *  that course's Stevens list (best places first; a long list folds). */
const XcTile = ({ t, listHref }: { t: XcBestTile; listHref: string }) => {
  const [open, setOpen] = useState(false);
  const courses = open ? t.courses : t.courses.slice(0, XC_COURSES_SHOWN);
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-fg">{xcDistanceName(t.distance)}</h3>
        {t.rank === 1 && <Badge kind="sr" />}
      </div>
      <div className="mt-1 flex items-end justify-between gap-3">
        <a
          href={xcMeetUrl(t.meet_id)}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-2xl font-semibold tabular-nums text-fg hover:text-link"
        >
          {formatXcTime(t.mark)}
        </a>
        <Sparkline points={t.spark} />
      </div>
      <p className="mt-0.5 text-xs uppercase tracking-wide text-fg-subtle">
        Personal Best · {t.races} {t.races === 1 ? "race" : "races"}
      </p>
      <dl className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
        {t.rank != null && (
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-fg-muted">
              <Link href={listHref} className="hover:text-fg hover:underline">
                All-time
              </Link>
            </dt>
            <dd className={`font-mono tabular-nums ${t.rank === 1 ? "font-semibold text-brand-ink" : "text-fg-subtle"}`}>
              #{t.rank}
            </dd>
          </div>
        )}
        {courses.map((c) => (
          <div key={c.course} className="flex items-baseline justify-between gap-3">
            <dt className="min-w-0 truncate text-fg-muted" title={c.course}>
              {c.course.split(",")[0]}
            </dt>
            <dd className="flex shrink-0 items-baseline gap-2 font-mono tabular-nums">
              <a href={xcMeetUrl(c.meet_id)} target="_blank" rel="noopener noreferrer" className="text-fg hover:text-link">
                {formatXcTime(c.mark)}
              </a>
              <span
                className={c.rank === 1 ? "font-semibold text-brand-ink" : "text-fg-subtle"}
                title={`#${c.rank} among Stevens runners on this course`}
              >
                #{c.rank}
              </span>
            </dd>
          </div>
        ))}
      </dl>
      {t.courses.length > XC_COURSES_SHOWN && (
        <button type="button" onClick={() => setOpen((v) => !v)} className="mt-2 text-sm text-link hover:underline">
          {open ? "Show fewer courses" : `+${t.courses.length - XC_COURSES_SHOWN} more courses`}
        </button>
      )}
    </Card>
  );
};

/** A runner's headline XC distance: their best all-time place, else their
 *  most-raced distance. The men's 5K is left out (it reads slow next to
 *  their 8K) unless it's all an XC-only runner has. */
const xcHeadline = (tiles: XcBestTile[], sex: string | null, xcOnly: boolean): XcBestTile | null => {
  const shown = tiles.filter((t) => !(sex === "m" && xcDistanceName(t.distance) === "5K"));
  return [...(shown.length || !xcOnly ? shown : tiles)].sort(
    (a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || b.races - a.races
  )[0] ?? null;
};

const AWARD_ICON: Record<Award["kind"], { Icon: typeof Medal; cls: string }> = {
  national: { Icon: Trophy, cls: "text-gold-edge" },
  record: { Icon: Star, cls: "text-brand-ink" },
  aa: { Icon: AwardIcon, cls: "text-brand-ink" },
  rtitle: { Icon: Trophy, cls: "text-gold-edge" },
  title: { Icon: Trophy, cls: "text-gold-edge" },
  region: { Icon: AwardIcon, cls: "text-brand-ink" },
  conf: { Icon: AwardIcon, cls: "text-brand-ink" },
  own: { Icon: Medal, cls: "text-sb" },
};

// A kind with several awards folds into one chip ("15 Conference titles")
// that opens its list; most impressive kinds first. The athlete's own awards
// are always listed (there are only a few).
const AWARD_GROUPS: { kind: Award["kind"]; label: (n: number) => string }[] = [
  { kind: "national", label: (n) => `${n} National titles` },
  { kind: "record", label: (n) => `${n} School records` },
  { kind: "aa", label: (n) => `${n} All-Americans` },
  { kind: "rtitle", label: (n) => `${n} Regional titles` },
  { kind: "title", label: (n) => `${n} Conference titles` },
  { kind: "region", label: (n) => `${n}× All-Region` },
  { kind: "conf", label: (n) => `${n}× All-Conference` },
  { kind: "own", label: (n) => `${n} awards` },
];

const AwardChip = ({ award }: { award: Award }) => {
  const { Icon, cls } = AWARD_ICON[award.kind];
  return (
    <li className="chip">
      <Icon className={`h-3.5 w-3.5 shrink-0 ${cls}`} aria-hidden />
      {award.text}
    </li>
  );
};

/** Titles, records, All-Americans and the rest from the results, then the
 *  athlete's own awards. A kind with one award shows it; a kind with more is
 *  one chip with a count that opens the list. */
const AwardsList = ({ awards }: { awards: Award[] }) => {
  const [open, setOpen] = useState<Award["kind"] | null>(null);
  if (awards.length === 0) return null;
  const groups = AWARD_GROUPS.map((g) => ({ ...g, items: awards.filter((a) => a.kind === g.kind) })).filter(
    (g) => g.items.length > 0
  );
  const shown = groups.find((g) => g.kind === open);
  return (
    <div className="mt-4">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-fg-muted">
        Awards
      </h2>
      <ul className="flex flex-wrap gap-2">
        {groups.map((g) => {
          if (g.items.length === 1 || g.kind === "own")
            return g.items.map((award, i) => <AwardChip key={`${g.kind}-${i}`} award={award} />);
          const { Icon, cls } = AWARD_ICON[g.kind];
          return (
            <li key={g.kind}>
              <button
                type="button"
                aria-expanded={open === g.kind}
                onClick={() => setOpen((k) => (k === g.kind ? null : g.kind))}
                className="chip transition-colors hover:border-link hover:text-fg aria-expanded:border-brand aria-expanded:text-fg"
              >
                <Icon className={`h-3.5 w-3.5 shrink-0 ${cls}`} aria-hidden />
                {g.label(g.items.length)}
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 text-fg-subtle transition-transform ${open === g.kind ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
            </li>
          );
        })}
      </ul>
      {shown && (
        <ul className="mt-2 flex flex-wrap gap-2 rounded-card border border-border bg-surface p-2">
          {shown.items.map((award, i) => (
            <AwardChip key={i} award={award} />
          ))}
        </ul>
      )}
    </div>
  );
};

const AthleteProfile = ({
  athlete,
  data,
  relayBests,
  ranks,
  prev,
  next,
}: {
  athlete: Athlete;
  data: AthletePageData; // progression, results log, honors: packed (lib/athletePageData)
  relayBests: RelayBest[];
  ranks: EventRankMap;
  prev: PickerAthlete | null;
  next: PickerAthlete | null;
}) => {
  const { progression, log, honors, xc } = useMemo(
    () => unpackAthletePage(data, athlete.athlete_id),
    [data, athlete.athlete_id]
  );
  const bestsRows = buildBests(progression);
  const displayName = athlete.nickname ? athlete.nickname : athlete.first_name;
  const fullName = `${displayName} ${athlete.last_name}`;

  const specialties = deriveSpecialties(progression, ranks);
  const headline = specialties[0] ?? null;
  const cprRecords = clubRecordsFor(athlete.athlete_id);
  const trackPB = headline
    ? progression.find((p) => p.event_id === headline.event_id && p.is_personal_best) ?? null
    : null;
  // the headline is the event they rank highest in all-time, track or cross
  // country (an XC distance's list, not a course's); a tie goes to track.
  // With no ranked mark, track leads and XC headlines only an XC-only runner.
  const xcBest = xc ? xcHeadline(xc.bests, athlete.sex, !!athlete.xc_only) : null;
  const xcLeads =
    xcBest != null &&
    (trackPB == null || (xcBest.rank != null && (headline?.rank == null || xcBest.rank < headline.rank)));
  const headlinePB = xcLeads ? null : trackPB;
  const xcTop = xcLeads ? xcBest : null;
  const hasResults = log.seasons.length > 0 || !!xc;
  // the other events they're known for, track and XC distances together
  // (the headline's is just above): ranked ones first by rank, then the
  // most raced; four at most. The men's 5K stays off, as in the headline.
  const chips: Chip[] = [
    ...specialties
      .filter((sp) => sp.event_id !== (headlinePB ? headline?.event_id : null))
      .map((sp) => ({ key: `t${sp.event_id}`, label: shortEventName(sp.event_name), rank: sp.rank, count: sp.count })),
    ...(xc?.bests ?? [])
      .filter((t) => t !== xcTop && !(athlete.sex === "m" && xcDistanceName(t.distance) === "5K"))
      .map((t) => ({ key: `x${t.distance}`, label: `${xcDistanceName(t.distance)} XC`, rank: t.rank, count: t.races })),
  ]
    .sort(bySpecialty)
    .slice(0, 4);
  // cross country's bests lead while it's their latest season (the fall)
  const latest = (keys: string[]) => Math.max(-Infinity, ...keys.map(seasonOrder));
  const xcFirst = !!xc && latest(xc.seasons.map((x) => x.key)) > latest(log.seasons.map((t) => t.key));

  const rankOf = (season: "indoor" | "outdoor", eventId: number) =>
    ranks[eventId]?.[season] ?? null;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <AthletePicker />
        {(prev || next) && (
          <nav className="ml-auto flex items-center gap-1 text-sm">
            {prev && (
              <Link
                href={`/athlete/${prev.athlete_id}`}
                className="inline-flex max-w-36 items-center gap-0.5 rounded-md px-2 py-1 text-fg-muted transition-colors hover:bg-surface hover:text-fg"
              >
                <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden />
                <span className="truncate">{pickerLabel(prev)}</span>
              </Link>
            )}
            {next && (
              <Link
                href={`/athlete/${next.athlete_id}`}
                className="inline-flex max-w-36 items-center gap-0.5 rounded-md px-2 py-1 text-fg-muted transition-colors hover:bg-surface hover:text-fg"
              >
                <span className="truncate">{pickerLabel(next)}</span>
                <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
              </Link>
            )}
          </nav>
        )}
      </div>

      <Card className="flex flex-wrap items-start gap-5 p-5 sm:gap-6 sm:p-6">
        <div className="relative mx-auto aspect-3/4 w-full max-w-[200px] shrink-0 overflow-hidden rounded-card border border-border sm:mx-0 sm:w-[200px]">
          <AthletePhoto athlete={athlete} sizes="200px" priority />
        </div>
        <div className="min-w-60 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h1 className="page-title">{fullName}</h1>
            <div className="flex shrink-0 items-center gap-1">
              <Link
                href={`/compare?a=${athlete.athlete_id}`}
                title="Compare with another athlete"
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-fg-muted transition-colors hover:bg-surface hover:text-fg"
              >
                <ArrowLeftRight className="h-4 w-4" aria-hidden />
                <span className="hidden sm:inline">Compare</span>
              </Link>
              <ShareButton title={`${fullName} — Stevens Stats`} />
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted">
            <span className="chip">
              {isFormerAthlete(athlete)
                ? alumniLabel(athlete)
                : YEAR_LABEL[athlete.year] ?? `Year ${athlete.year}`}
            </span>
            {athlete.sex && (
              xc ? (
                <span>
                  {athlete.sex === "m" ? "Men's" : "Women's"}{" "}
                  {athlete.xc_only ? "Cross Country" : "Track & Field and Cross Country"}
                </span>
              ) : (
                <span>{athlete.sex === "m" ? "Men's" : "Women's"} Track &amp; Field</span>
              )
            )}
          </div>

          {honors.summary.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Honors">
              {honors.summary.map((h, i) => (
                <li
                  key={h.text}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${
                    i === 0
                      ? "bg-brand text-brand-fg"
                      : "bg-brand-wash text-brand-ink"
                  }`}
                >
                  {h.kind === "record" ? (
                    <Star className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  ) : (
                    <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  )}
                  {h.text}
                </li>
              ))}
            </ul>
          )}

          {headline && headlinePB && (
            <p className="mt-3 text-lg text-fg">
              <span className="font-semibold">{shortEventName(headline.event_name)}</span>{" "}
              <span className="font-mono tabular-nums text-fg-muted">
                PB {formatMark(headlinePB.mark, markKind(headline.event_id))}
              </span>
              {headline.rank != null && (
                <>
                  {" · "}
                  {headline.rank === 1 ? (
                    <span className="font-semibold text-brand-ink">School Record</span>
                  ) : (
                    <span className="text-fg-muted">#{headline.rank} all-time</span>
                  )}
                </>
              )}
            </p>
          )}

          {xcTop && (
            <p className="mt-3 text-lg text-fg">
              <span className="font-semibold">{xcDistanceName(xcTop.distance)} XC</span>{" "}
              <span className="font-mono tabular-nums text-fg-muted">PB {formatXcTime(xcTop.mark)}</span>
              {xcTop.rank != null && (
                <>
                  {" · "}
                  {xcTop.rank === 1 ? (
                    <span className="font-semibold text-brand-ink">School Record</span>
                  ) : (
                    <span className="text-fg-muted">#{xcTop.rank} all-time</span>
                  )}
                </>
              )}
            </p>
          )}

          {/* the other events they're known for (the headline's is just above) */}
          {chips.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {chips.map((c) => (
                <span key={c.key} className="chip">
                  {c.label}
                  {c.rank != null && <span className="text-fg-subtle">#{c.rank}</span>}
                </span>
              ))}
            </div>
          )}

          {athlete.bio && <p className="mt-4 leading-relaxed text-fg">{athlete.bio}</p>}

          <AwardsList awards={honors.awards} />

          {cprRecords.length > 0 && (
            <div className="mt-4">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-fg-muted">
                <Link
                  href={recordsHref("club", genderSlug(athlete.sex))}
                  className="hover:text-fg hover:underline"
                >
                  Castle Point Racing club records
                </Link>
              </h2>
              <ul className="flex flex-wrap gap-2">
                {cprRecords.map((r) => (
                  <li key={`${r.surface}-${r.event}`}>
                    <Link
                      href={recordsHref("club", genderSlug(r.gender))}
                      className="chip transition-colors hover:border-link hover:text-fg"
                    >
                      <Trophy className="h-3.5 w-3.5 shrink-0 text-brand-ink" aria-hidden />
                      {r.event}
                      <span className="text-fg-subtle">{surfaceLabel(r.surface)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Card>

      <Championships finishes={honors.finishes} />

      <div>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="section-title">Bests</h2>
          {hasResults && (
            <JumpLink to="results" className="text-sm text-link hover:underline">
              Meet-by-meet results ↓
            </JumpLink>
          )}
        </div>
        {bestsRows.length + relayBests.length + (xc?.bests.length ?? 0) > 0 ? (
          <div className="flex flex-col gap-8">
            {bestsRows.length + relayBests.length > 0 && (
              <div>
              {/* with cross country first, the track bests get a heading too */}
              {xcFirst && <h3 className="mb-3 text-lg font-semibold text-fg">Track &amp; Field</h3>}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {bestsRows.map((row) => {
                  const kind = markKind(row.event_id);
                  const ri = rankOf("indoor", row.event_id);
                  const ro = rankOf("outdoor", row.event_id);
                  const pb = row.personal_best!;
                  const evPerfs = progression
                    .filter((p) => p.event_id === row.event_id)
                    .sort((a, b) => a.date.localeCompare(b.date));
                  const hib = evPerfs[0]?.higher_is_better ?? false;
                  const spark = bestProgression(evPerfs, hib).map((p) => Number(p.mark));
                  const pbText = formatMark(pb.mark, kind);

                  const markLink = (p: Perf) =>
                    p.source === "list" ? (
                      <span className="text-fg" title={LIST_MARK_NOTE}>
                        {formatMark(p.mark, kind)}
                        <ListMarker />
                      </span>
                    ) : (
                      <a
                        href={p.result_link ?? undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-fg hover:text-link"
                      >
                        {formatMark(p.mark, kind)}
                      </a>
                    );
                  const hasListMark = [
                    pb,
                    row.indoor_overall_best,
                    row.outdoor_overall_best,
                    row.indoor_season_best,
                    row.outdoor_season_best,
                    row.collegiate_best,
                  ].some((p) => p?.source === "list");

                  const detailRows: { label: string; best: Perf; rank: number | null }[] = [
                    { label: "Indoor", best: row.indoor_overall_best, rank: ri },
                    { label: "Outdoor", best: row.outdoor_overall_best, rank: ro },
                    { label: "Indoor SB", best: row.indoor_season_best, rank: null },
                    { label: "Outdoor SB", best: row.outdoor_season_best, rank: null },
                    {
                      label: "Collegiate",
                      best:
                        row.collegiate_best &&
                        formatMark(row.collegiate_best.mark, kind) !== pbText
                          ? row.collegiate_best
                          : null,
                      rank: null,
                    },
                  ].filter(
                    (r): r is { label: string; best: Perf; rank: number | null } => r.best != null
                  );

                  return (
                    <Card key={row.event_id} className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold text-fg">{shortEventName(row.event_name)}</h3>
                        {(ri === 1 || ro === 1) && <Badge kind="sr" />}
                      </div>

                      <div className="mt-1 flex items-end justify-between gap-3">
                        {pb.source === "list" ? (
                          <span
                            className="font-mono text-2xl font-semibold tabular-nums text-fg"
                            title={LIST_MARK_NOTE}
                          >
                            {pbText}
                            <ListMarker />
                          </span>
                        ) : (
                          <a
                            href={pb.result_link ?? undefined}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-mono text-2xl font-semibold tabular-nums text-fg hover:text-link"
                          >
                            {pbText}
                          </a>
                        )}
                        <Sparkline points={spark} />
                      </div>
                      <p className="mt-0.5 text-xs uppercase tracking-wide text-fg-subtle">
                        Personal Best
                      </p>

                      {detailRows.length > 0 && (
                        <dl className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
                          {detailRows.map((r) => (
                            <div
                              key={r.label}
                              className="flex items-baseline justify-between gap-3"
                            >
                              <dt className="text-fg-muted">{r.label}</dt>
                              <dd className="flex items-baseline gap-2 font-mono tabular-nums">
                                {markLink(r.best)}
                                {r.rank != null && (
                                  <span
                                    className={
                                      r.rank === 1
                                        ? "font-semibold text-brand-ink"
                                        : "text-fg-subtle"
                                    }
                                  >
                                    #{r.rank}
                                  </span>
                                )}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}

                      {hasListMark && (
                        <p className="mt-3 text-xs text-fg-subtle">
                          <span aria-hidden="true">*</span> From the team records list;
                          this meet isn&apos;t on TFRRS.
                        </p>
                      )}
                    </Card>
                  );
                })}
                {relayBests.map((b) => (
                  <RelayTile key={b.event} b={b} />
                ))}
              </div>
              </div>
            )}

            {xc && xc.bests.length > 0 && (
              <div className={xcFirst ? "order-first" : undefined}>
                <h3 className="mb-3 text-lg font-semibold text-fg">Cross Country</h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {xc.bests.map((t) => (
                    <XcTile key={t.distance} t={t} listHref={recordsHref("xc", genderSlug(athlete.sex))} />
                  ))}
                </div>
              </div>
            )}

            {progression.length > 0 && (
              <div>
                <h3 className="mb-3 text-lg font-semibold text-fg">College Best Progression</h3>
                <EventCharts data={progression} />
              </div>
            )}
          </div>
        ) : (
          <EmptyState icon={LineChart} title="No results on file yet">
            Once {athlete.nickname ?? athlete.first_name} has marks in the
            system, bests and progression charts will show up here.
          </EmptyState>
        )}
      </div>

      {hasResults && <ResultsLog log={log} xc={xc?.seasons} finishes={honors.finishes} />}
    </div>
  );
};

export default AthleteProfile;
