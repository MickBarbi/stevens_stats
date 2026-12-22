"use client";

import ShareButton from "@/components/ui/ShareButton";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import Link from "@/components/ui/Link";
import {
  Combobox,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
} from "@headlessui/react";
import { ArrowLeftRight, ChevronsUpDown, Search, UserPlus, X } from "lucide-react";
import type { PickerAthlete } from "@/lib/data";
import { isFormerAthlete } from "@/lib/athlete";
import { formatMark, markKind } from "@/lib/format";
import { formatXcTime, isXcEventId, xcEventId, xcGap } from "@/lib/xc";
import AthletePhoto from "@/components/ui/AthletePhoto";
import Card from "@/components/ui/Card";

// Recharts is the biggest chunk of this page's JS and doesn't tree-shake
// well — load it only once both athletes' summary cards have rendered.
const CompareChart = dynamic(() => import("./CompareChart"), {
  loading: () => <div className="h-[190px] animate-pulse rounded-card bg-surface" />,
});

// ---- data shapes (/compare-data/<id>, built by lib/publicData.ts) ----------
type EvRow = {
  e: number; // event_id
  s: "i" | "o" | "x"; // season ("x": cross country, e is a stand-in id)
  pb: number;
  d: string; // PB date (YYYY-MM-DD)
  r: number | null; // all-time team rank
  p: [string, number][]; // monotonic best-mark progression: [date, mark]
};
type Row = {
  id: number;
  n: string;
  x: "m" | "f" | null;
  alt?: string;
  f?: 1; // former athlete
  gy?: number; // graduation year
  st?: string; // status
  ev: EvRow[];
  c?: [string, number, number, string][]; // XC course bests: course, event id, time, date
  h?: ([string, number, number] | [string, number, number, number])[]; // every result: date, event id, mark, meet (index into mt)
  mt?: [string, string][]; // the meets in h: name, page slug
};
type EventMeta = Record<number, { name: string; hib: boolean }>;

// the athletes' colours, in picking order: red, blue, and green for an
// optional third
const SIDE = [
  { key: "a", color: "var(--brand)", dot: "bg-brand" },
  { key: "b", color: "var(--link)", dot: "bg-(--link)" },
  { key: "c", color: "var(--pb)", dot: "bg-(--pb)" },
] as const;
const SLOTS = ["a", "b", "c"] as const;

// ---- helpers ---------------------------------------------------------------

const XC_5K = xcEventId("5k");

/** Cross country cards: the list distances first (8K, 6K, then 5K), then
 *  the rest, longest first. */
const XC_ORDER = ["8k", "6k", "5k"].map(xcEventId);
const xcOrd = (e: number) => {
  const i = XC_ORDER.indexOf(e);
  return i >= 0 ? i : XC_ORDER.length - e / 1e5; // e is minus the metres
};

/** Aug through Nov: cross country's cards lead. */
const inXcSeason = () => {
  const m = new Date().getMonth();
  return m >= 7 && m <= 10;
};

const numOrNull = (s: string | null): number | null => {
  const n = Number(s);
  return s && Number.isFinite(n) ? n : null;
};

const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const seasonLabel = (s: "i" | "o" | "x") =>
  s === "i" ? "Indoor" : s === "o" ? "Outdoor" : "Cross Country";

/** A mark in its event's format (XC times to the tenth). */
const fmtMark = (e: number, v: number) => (isXcEventId(e) ? formatXcTime(v) : formatMark(v, markKind(e)));

// the size of a PB gap, in the event's own unit
const deltaText = (d: number, kind: ReturnType<typeof markKind>, xc = false) => {
  if (xc) return `${xcGap(d)} s`;
  if (kind === "points") return `${Math.round(d)} pts`;
  if (kind === "distance") return `${d.toFixed(2)} m`;
  return `${d.toFixed(2)} s`;
};

const fmtDate = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  });

const standing = (r: Row): string => {
  if (!r.f) return "Current athlete";
  if (r.st === "transferred") return "Transferred";
  if (r.gy) return `Class of '${String(r.gy).slice(-2)}`;
  return "Alum";
};

// ---- athlete picker ------------------------------------------------------

function AthleteCombobox({
  athletes,
  value,
  exclude,
  onChange,
  placeholder,
}: {
  athletes: PickerAthlete[];
  value: PickerAthlete | null;
  exclude: number[];
  onChange: (a: PickerAthlete | null) => void;
  placeholder: string;
}) {
  const [query, setQuery] = useState("");
  const label = (a: PickerAthlete) =>
    `${a.nickname ? a.nickname : a.first_name} ${a.last_name}`;

  const options = useMemo(() => {
    const q = fold(query.trim());
    const pool = athletes.filter((a) => !exclude.includes(a.athlete_id));
    if (!q) return pool.slice(0, 8);
    return pool
      .filter((a) => fold(`${a.first_name} ${a.nickname ?? ""} ${a.last_name}`).includes(q))
      .slice(0, 8);
  }, [athletes, query, exclude]);

  return (
    <Combobox
      value={value}
      onChange={(a: PickerAthlete | null) => {
        onChange(a);
        setQuery("");
      }}
    >
      <div className="relative">
        <div className="flex items-center gap-2 rounded-md border border-border bg-surface px-3 focus-within:border-link">
          <Search className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
          <ComboboxInput
            className="w-full bg-transparent py-2.5 text-sm text-fg placeholder:text-fg-subtle focus:outline-hidden"
            placeholder={placeholder}
            displayValue={(a: PickerAthlete | null) => (a ? label(a) : "")}
            onChange={(e) => setQuery(e.target.value)}
          />
          {value ? (
            <button
              type="button"
              aria-label="Clear"
              onClick={() => onChange(null)}
              className="shrink-0 rounded-sm p-0.5 text-fg-subtle hover:text-fg"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          ) : (
            <ChevronsUpDown className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
          )}
        </div>
        <ComboboxOptions className="card absolute z-20 mt-1 max-h-72 w-full overflow-y-auto p-1.5">
          {options.length === 0 ? (
            <p className="px-3 py-4 text-center text-sm text-fg-subtle">
              No athletes found
            </p>
          ) : (
            options.map((a) => (
              <ComboboxOption
                key={a.athlete_id}
                value={a}
                className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 text-sm data-focus:bg-surface"
              >
                <span className="truncate text-fg">{label(a)}</span>
                {isFormerAthlete(a) && (
                  <span className="shrink-0 rounded-full border border-border px-1.5 text-2xs font-semibold uppercase leading-4 text-fg-subtle">
                    alum
                  </span>
                )}
              </ComboboxOption>
            ))
          )}
        </ComboboxOptions>
      </div>
    </Combobox>
  );
}

// ---- summary card for a picked athlete ---------------------------------

function AthleteHeader({
  picker,
  row,
  eventMeta,
}: {
  picker: PickerAthlete;
  row: Row | undefined;
  eventMeta: EventMeta;
}) {
  const name = `${picker.nickname ? picker.nickname : picker.first_name} ${picker.last_name}`;

  // headline = best rank (a tie goes to track), else most progression
  // points, else lowest event id. The men's 5K XC never headlines (it reads
  // slow next to the 8K) unless it's all they have, as on the profile.
  const headline = useMemo(() => {
    if (!row || row.ev.length === 0) return null;
    const men5k = (e: EvRow) => row.x === "m" && e.e === XC_5K;
    const pool = row.ev.some((e) => !men5k(e)) ? row.ev.filter((e) => !men5k(e)) : row.ev;
    return [...pool].sort(
      (x, y) =>
        (x.r ?? 99) - (y.r ?? 99) ||
        Number(x.s === "x") - Number(y.s === "x") ||
        y.p.length - x.p.length ||
        x.e - y.e
    )[0];
  }, [row]);

  return (
    <Card className="flex items-start gap-4 p-4">
      <div className="relative aspect-3/4 w-20 shrink-0 overflow-hidden rounded-md border border-border">
        <AthletePhoto athlete={picker} sizes="80px" />
      </div>
      <div className="min-w-0 flex-1">
        <Link
          href={`/athlete/${picker.athlete_id}`}
          className="font-semibold text-fg hover:text-link"
        >
          {name}
        </Link>
        <p className="mt-0.5 text-sm text-fg-muted">
          {row
            ? standing(row)
            : isFormerAthlete(picker)
              ? "Alum"
              : "Current athlete"}
          {row?.x && ` · ${row.x === "m" ? "Men's" : "Women's"}`}
        </p>
        {headline && (
          <p className="mt-2 text-sm">
            <span className="font-medium text-fg">
              {eventMeta[headline.e]?.name ?? headline.e}
            </span>{" "}
            <span className="font-mono tabular-nums text-fg-muted">
              {fmtMark(headline.e, headline.pb)}
            </span>
            {headline.r != null && (
              <span
                className={
                  headline.r === 1
                    ? " font-semibold text-brand-ink"
                    : " text-fg-subtle"
                }
              >
                {" · "}
                {headline.r === 1 ? "School Record" : `#${headline.r} all-time`}
              </span>
            )}
          </p>
        )}
      </div>
    </Card>
  );
}

// ---- shared helpers ------------------------------------------------------

/** The slots with a value, as their indexes (0 a, 1 b, 2 c). */
type Slot = 0 | 1 | 2;

/** The slot holding the best value among those given, or null when the top
 *  is tied (or fewer than two are there). */
const bestSlot = (vals: (number | null | undefined)[], hib: boolean): Slot | null => {
  const there = vals.flatMap((v, i) => (v == null ? [] : [{ v, i: i as Slot }]));
  if (there.length < 2) return null;
  there.sort((x, y) => (hib ? y.v - x.v : x.v - y.v));
  return there[0].v === there[1].v ? null : there[0].i;
};

/** A mark, or a dash where that athlete has none. */
function Mark({ slot, v, e, best, name }: { slot: Slot; v: number | null | undefined; e: number; best: boolean; name: string }) {
  return (
    <span className="inline-flex items-baseline justify-end gap-1.5">
      <span className={`h-2 w-2 shrink-0 self-center rounded-full ${SIDE[slot].dot}`} aria-hidden />
      <span
        className={`font-mono tabular-nums ${v == null ? "text-fg-subtle" : best ? "font-semibold text-fg" : "text-fg-muted"}`}
        title={name}
      >
        {v == null ? "—" : fmtMark(e, v)}
      </span>
    </span>
  );
}

// ---- cross country: same-course times -------------------------------------

/** Courses differ, so a distance's times across all courses aren't like for
 *  like: the courses at least two of them ran at this distance, each one's
 *  best there. */
function SameCourse({
  e,
  slots,
  courses,
  names,
}: {
  e: number;
  slots: Slot[];
  courses: Row["c"][]; // by slot
  names: string[];
}) {
  const [all, setAll] = useState(false);
  const byCourse = new Map<string, { t: (number | null)[]; last: string }>();
  for (const i of slots)
    for (const [course, ev, t, d] of courses[i] ?? []) {
      if (ev !== e) continue;
      const c = byCourse.get(course) ?? { t: [null, null, null], last: "" };
      c.t[i] = t;
      if (d > c.last) c.last = d;
      byCourse.set(course, c);
    }
  // the most recently raced first (anyone's best there)
  const both = [...byCourse]
    .filter(([, c]) => c.t.filter((t) => t != null).length >= 2)
    .map(([course, c]) => ({ course, ...c }))
    .sort((x, y) => y.last.localeCompare(x.last));
  const shown = all ? both : both.slice(0, COURSES_SHOWN);
  const many = slots.length > 2;
  return (
    <div className="mt-3 text-sm">
      <p className="text-xs text-fg-subtle">
        Bests above are on any course; courses differ.
        {both.length > 0 ? " On the same course:" : " They haven't raced this distance on the same course."}
      </p>
      {both.length > 0 && (
        <ul className="mt-1.5 divide-y divide-border overflow-hidden rounded-md border border-border">
          {shown.map((c) => {
            const best = bestSlot(c.t, false);
            return (
              <li
                key={c.course}
                className={`gap-x-3 gap-y-0.5 px-3 py-1.5 ${many ? "grid grid-cols-3 sm:flex sm:items-baseline" : "flex flex-wrap items-baseline"}`}
              >
                <span className={`min-w-0 flex-1 text-fg-muted ${many ? "col-span-3" : ""}`} title={c.course}>
                  {/* phones: the course without its town */}
                  <span className="sm:hidden">{c.course.split(",")[0]}</span>
                  <span className="hidden sm:inline">{c.course}</span>
                </span>
                {slots.map((i) => (
                  <Mark key={i} slot={i} v={c.t[i]} e={e} best={best === i} name={names[i]} />
                ))}
              </li>
            );
          })}
        </ul>
      )}
      {both.length > COURSES_SHOWN && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-1.5 text-xs text-link hover:underline">
          {all ? "Show fewer courses" : `Show all ${both.length} courses`}
        </button>
      )}
    </div>
  );
}

const COURSES_SHOWN = 3;

type Sport = "all" | "track" | "xc";
const SPORTS: { value: Sport; label: string }[] = [
  { value: "track", label: "Track" },
  { value: "xc", label: "XC" },
  { value: "all", label: "All" },
];

// ---- head to head ------------------------------------------------------

/** A meet's name made to fit a race tile: the year (the tile has the date)
 *  and the long conference and sport words go. */
const shortMeet = (name: string) =>
  name
    .replace(/\b(19|20)\d\d\b/g, "")
    .replace(/Middle Atlantic Conference/g, "MAC")
    .replace(/Eastern College Athletic Conference/g, "ECAC")
    .replace(/NCAA Division III/g, "NCAA DIII")
    .replace(/Track & Field/g, "T&F")
    .replace(/Cross Country/g, "XC")
    .replace(/Championships?/g, "Champs")
    .replace(/\s+/g, " ")
    .trim();

/** "Nov 14, 2026" */
const dayDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

type Meeting = {
  date: string;
  e: number;
  marks: (number | null)[]; // by slot
  winner: Slot | null;
  meet: [string, string] | null; // name, page slug
};

/** Every time two or more of them were in the same event on the same day
 *  (each one's best mark there that day), and who was best. */
const meetings = (rows: (Row | undefined)[], meta: EventMeta): Meeting[] => {
  const hib = (e: number) => meta[e]?.hib ?? false;
  const marks = new Map<string, (number | null)[]>();
  const meets = new Map<string, [string, string]>();
  rows.forEach((r, i) => {
    for (const [d, e, v, mi] of r?.h ?? []) {
      const k = `${d}|${e}`;
      const m = marks.get(k) ?? [null, null, null];
      const cur = m[i];
      if (cur == null || (hib(e) ? v > cur : v < cur)) m[i] = v;
      marks.set(k, m);
      if (mi != null && r?.mt?.[mi] && !meets.has(k)) meets.set(k, r.mt[mi]);
    }
  });
  const out: Meeting[] = [];
  for (const [k, m] of marks) {
    if (m.filter((v) => v != null).length < 2) continue;
    const e = Number(k.slice(11));
    out.push({ date: k.slice(0, 10), e, marks: m, winner: bestSlot(m, hib(e)), meet: meets.get(k) ?? null });
  }
  return out.sort((x, y) => y.date.localeCompare(x.date));
};

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** A big "12 – 3" (or "3 – 4 – 2") in the athletes' colours, who leads,
 *  and a note. */
function Tally({ title, note, counts, slots, ties, names, small = false }: {
  title: string;
  note: string;
  counts: number[]; // by slot
  slots: Slot[];
  ties: number;
  names: string[];
  small?: boolean; // three athletes: the size of the head-to-head numbers
}) {
  const top = Math.max(...slots.map((i) => counts[i]));
  const leaders = slots.filter((i) => counts[i] === top);
  return (
    // centred in its column on wider screens
    <div className="sm:text-center">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-fg-muted">{title}</h3>
      <p
        className={`mt-1 flex items-baseline gap-3 font-mono font-bold tabular-nums sm:justify-center ${small ? "text-3xl" : "text-4xl"}`}
      >
        {slots.map((i, n) => (
          <span key={i} className="contents">
            {n > 0 && <span className="text-2xl text-fg-subtle">–</span>}
            <span style={{ color: SIDE[i].color }}>{counts[i]}</span>
          </span>
        ))}
        {ties > 0 && <span className="font-sans text-sm font-normal text-fg-subtle">{ties} tied</span>}
      </p>
      <p className="mt-1 text-sm text-fg-muted">
        {leaders.length === 1 ? `${names[leaders[0]]} leads` : leaders.length === slots.length ? "Even" : "Tied at the top"} · {note}
      </p>
    </div>
  );
}

/** Three athletes: each pair's record against each other. */
function PairTallies({ races, slots, names, meta }: { races: Meeting[]; slots: Slot[]; names: string[]; meta: EventMeta }) {
  // races all three were in, and who won each
  const all3 = races.filter((r) => slots.every((k) => r.marks[k] != null));
  const wins3 = [0, 0, 0];
  for (const r of all3) if (r.winner != null) wins3[r.winner]++;
  const ties3 = all3.filter((r) => r.winner == null).length;
  const top3 = Math.max(...slots.map((k) => wins3[k]));
  const lead3 = slots.filter((k) => wins3[k] === top3);
  const pairs: [Slot, Slot][] = [];
  for (let x = 0; x < slots.length; x++) for (let y = x + 1; y < slots.length; y++) pairs.push([slots[x], slots[y]]);
  return (
    <div className="sm:text-center">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-fg-muted">Head to head</h3>
      {/* one grid for the three rows, so the columns line up: left on a
          phone, centred on wider screens */}
      <ul className="mt-2 grid w-fit grid-cols-[auto_auto_auto_auto_auto] items-baseline gap-x-2.5 gap-y-1 text-sm sm:mx-auto sm:grid-cols-[auto_auto_auto_auto_auto_auto]">
        {pairs.map(([i, j]) => {
          const both = races.filter((r) => r.marks[i] != null && r.marks[j] != null);
          let wi = 0;
          let wj = 0;
          for (const r of both) {
            const w = bestSlot([r.marks[i], r.marks[j]], meta[r.e]?.hib ?? false);
            if (w === 0) wi++;
            else if (w === 1) wj++;
          }
          return (
            // name, score – score, name, races: lined up row to row
            <li key={`${i}${j}`} className="contents">
              <span className="truncate text-right text-fg-muted" title={names[i]}>
                <span className="sm:hidden">{names[i].split(" ")[0]}</span>
                <span className="hidden sm:inline">{names[i]}</span>
              </span>
              <span className="text-right font-mono text-3xl font-bold tabular-nums" style={{ color: SIDE[i].color }}>{wi}</span>
              <span className="text-fg-subtle">–</span>
              <span className="font-mono text-3xl font-bold tabular-nums" style={{ color: SIDE[j].color }}>{wj}</span>
              <span className="truncate text-left text-fg-muted" title={names[j]}>
                <span className="sm:hidden">{names[j].split(" ")[0]}</span>
                <span className="hidden sm:inline">{names[j]}</span>
              </span>
              {/* the count is the sum, so phones go without it */}
              <span className="hidden pl-3 text-right text-xs text-fg-subtle sm:block">{plural(both.length, "race")}</span>
            </li>
          );
        })}
      </ul>
      {all3.length > 0 && (
        // the races all three ran: who won each
        <div className="mt-4 border-t border-border pt-4">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-fg-muted">All three</h3>
          <p className="mt-1 flex items-baseline gap-3 font-mono text-3xl font-bold tabular-nums sm:justify-center">
            {slots.map((k, n) => (
              <span key={k} className="contents">
                {n > 0 && <span className="text-2xl text-fg-subtle">–</span>}
                <span style={{ color: SIDE[k].color }}>{wins3[k]}</span>
              </span>
            ))}
          </p>
          <p className="mt-0.5 text-sm text-fg-muted">
            {lead3.length === 1 ? `${names[lead3[0]]} wins most` : "Tied for the most wins"} ·{" "}
            {plural(all3.length, "race")} all three ran{ties3 > 0 ? ` · ${ties3} tied` : ""}
          </p>
        </div>
      )}
    </div>
  );
}

function HeadToHead({ rows, slots, shared, meta, names, keep }: {
  rows: (Row | undefined)[]; // by slot
  slots: Slot[];
  shared: SharedEvent[];
  meta: EventMeta;
  names: string[];
  keep: (e: number) => boolean; // the sport toggle
}) {
  const [open, setOpen] = useState(false);
  const races = useMemo(() => meetings(rows, meta).filter((r) => keep(r.e)), [rows, meta, keep]);
  const three = slots.length > 2;
  const count = (ws: (Slot | null)[]) => {
    const c = [0, 0, 0];
    for (const w of ws) if (w != null) c[w]++;
    return { counts: c, ties: ws.filter((w) => w == null).length };
  };
  const h2h = count(races.map((r) => r.winner));
  // personal bests: in each shared event, whose is best
  const pbs = count(shared.map((ev) => bestSlot(ev.rows.map((r) => r?.pb), meta[ev.e]?.hib ?? false)));
  return (
    <Card className="p-5">
      <div className="grid gap-6 sm:grid-cols-2">
        {races.length === 0 ? (
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-fg-muted">Head to head</h3>
            <p className="mt-2 text-sm text-fg-muted">They haven&apos;t raced the same event on the same day.</p>
          </div>
        ) : three ? (
          <PairTallies races={races} slots={slots} names={names} meta={meta} />
        ) : (
          <Tally
            title="Head to head"
            note={`${plural(races.length, "race")} against each other`}
            counts={h2h.counts}
            slots={slots}
            ties={h2h.ties}
            names={names}
          />
        )}
        {shared.length > 0 && (
          <Tally
            title="Personal bests"
            note={`the ${three ? "best" : "better"} PB in ${plural(shared.length, "shared event")}`}
            counts={pbs.counts}
            slots={slots}
            ties={pbs.ties}
            names={names}
            small={three}
          />
        )}
      </div>
      {races.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <button type="button" onClick={() => setOpen((v) => !v)} className="text-sm text-link hover:underline">
            {open ? "Hide the races" : `Show the ${plural(races.length, "race")}`}
          </button>
          {open && (
            // a tile per race, tinted the winner's colour with their edge
            // down the left (a tie stays plain); two or three across
            <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {races.map((r) => (
                <li
                  key={`${r.date}-${r.e}`}
                  className={`grid items-center gap-x-3 rounded-md border border-border border-l-4 px-3 py-1.5 ${
                    three ? "grid-cols-3" : "grid-cols-[minmax(0,1fr)_auto_auto]"
                  }`}
                  style={
                    r.winner == null
                      ? undefined
                      : {
                          borderLeftColor: SIDE[r.winner].color,
                          backgroundColor: `color-mix(in srgb, ${SIDE[r.winner].color} 9%, transparent)`,
                        }
                  }
                >
                  {three ? (
                    // three: the event and date over a row of the marks
                    <span className="col-span-3 flex min-w-0 items-baseline justify-between gap-2">
                      <span className="truncate font-medium text-fg">{meta[r.e]?.name ?? r.e}</span>
                      <span className="shrink-0 text-xs text-fg-subtle">{dayDate(r.date)}</span>
                    </span>
                  ) : (
                    <span className="min-w-0">
                      <span className="block text-xs text-fg-subtle">{dayDate(r.date)}</span>
                      <span className="block truncate font-medium text-fg">{meta[r.e]?.name ?? r.e}</span>
                    </span>
                  )}
                  {slots.map((i) => (
                    <Mark key={i} slot={i} v={r.marks[i]} e={r.e} best={r.winner === i} name={names[i]} />
                  ))}
                  {r.meet && (
                    <Link
                      href={`/meet/${r.meet[1]}`}
                      className="col-span-3 truncate text-xs text-fg-muted hover:text-link hover:underline"
                      title={r.meet[0]}
                    >
                      {shortMeet(r.meet[0])}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}

// ---- page --------------------------------------------------------------

/** An event at least two of them have: each one's line in it, by slot. */
type SharedEvent = { e: number; s: EvRow["s"]; rows: (EvRow | undefined)[] };

export default function CompareClient({
  athletes,
  eventMeta,
}: {
  athletes: PickerAthlete[];
  eventMeta: EventMeta;
}) {
  const router = useRouter();
  const params = useSearchParams();

  // each athlete's data is its own small file (/compare-data/<id>), fetched
  // when picked: id -> row, or null for an athlete with no results
  const [rows, setRows] = useState<ReadonlyMap<number, Row | null>>(new Map());
  const [ids, setIdsState] = useState<(number | null)[]>(() => SLOTS.map((k) => numOrNull(params.get(k))));
  // the third picker, open (an empty slot) or not
  const [thirdOpen, setThirdOpen] = useState(() => numOrNull(params.get("c")) != null);

  const requested = useRef(new Set<number>());
  useEffect(() => {
    for (const id of ids) {
      if (id == null || requested.current.has(id)) continue;
      requested.current.add(id);
      fetch(`/compare-data/${id}`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((row: Row | null) => setRows((m) => new Map(m).set(id, row)));
    }
  }, [ids]);

  const pickerById = useMemo(
    () => new Map(athletes.map((a) => [a.athlete_id, a])),
    [athletes]
  );
  const rowById = useMemo(
    () => new Map([...rows].filter((e): e is [number, Row] => e[1] != null)),
    [rows]
  );

  const setIds = useCallback(
    (next: (number | null)[]) => {
      // a third athlete moves up when one of the first two is cleared
      const n = [...next];
      if (n[2] != null && (n[0] == null || n[1] == null)) {
        n[n[0] == null ? 0 : 1] = n[2];
        n[2] = null;
        setThirdOpen(false);
      }
      setIdsState(n);
      const q = new URLSearchParams();
      n.forEach((id, i) => id && q.set(SLOTS[i], String(id)));
      router.replace(q.toString() ? `/compare?${q}` : "/compare", {
        scroll: false,
      });
    },
    [router]
  );
  const setSlot = (i: number, id: number | null) => setIds(ids.map((x, j) => (j === i ? id : x)));

  const picks = ids.map((id) => (id != null ? pickerById.get(id) ?? null : null));
  const slotRows = useMemo(() => ids.map((id) => (id != null ? rowById.get(id) : undefined)), [ids, rowById]);
  const slots = useMemo(() => ([0, 1, 2] as Slot[]).filter((i) => ids[i] != null && pickerById.has(ids[i]!)), [ids, pickerById]);
  const names = picks.map((p, i) => (p ? `${p.nickname ?? p.first_name} ${p.last_name}` : "ABC"[i]));
  const bothPicked = picks[0] != null && picks[1] != null;
  // every picked athlete's file is in (a missing one counts: no results)
  const data = bothPicked && slots.every((i) => rows.has(ids[i]!));
  const three = slots.length > 2;

  // Track / XC / All: which events, races and tallies show. Offered when
  // the athletes have both sports between them.
  const [sport, setSport] = useState<Sport>("all");
  const hasBoth = useMemo(() => {
    const ev = slots.flatMap((i) => slotRows[i]?.ev ?? []);
    return ev.some((e) => e.s === "x") && ev.some((e) => e.s !== "x");
  }, [slots, slotRows]);
  const shownSport: Sport = hasBoth ? sport : "all";
  const keep = useCallback(
    (e: number) => shownSport === "all" || (shownSport === "xc") === isXcEventId(e),
    [shownSport]
  );

  // shared (two or more of them) vs one athlete's own events, keyed by
  // `${event_id}|${season}`
  const { shared, only } = useMemo(() => {
    const key = (e: EvRow) => `${e.e}|${e.s}`;
    const byKey = new Map<string, (EvRow | undefined)[]>();
    for (const i of slots)
      for (const e of slotRows[i]?.ev ?? []) {
        if (!keep(e.e)) continue;
        const k = key(e);
        const r = byKey.get(k) ?? [undefined, undefined, undefined];
        r[i] = e;
        byKey.set(k, r);
      }
    const shared: SharedEvent[] = [];
    const only: EvRow[][] = [[], [], []];
    for (const r of byKey.values()) {
      const there = slots.filter((i) => r[i]);
      const e = r[there[0]]!;
      if (there.length >= 2) shared.push({ e: e.e, s: e.s, rows: r });
      else only[there[0]].push(e);
    }
    // track by event, indoor before outdoor; cross country after it (before
    // it through the fall), 8K, 6K, 5K, then the rest
    const xcBase = inXcSeason() ? -1e7 : 1e7;
    const ord = (e: { e: number; s: EvRow["s"] }) =>
      e.s === "x" ? xcBase + xcOrd(e.e) : e.e * 2 + (e.s === "i" ? 0 : 1);
    shared.sort((x, y) => ord(x) - ord(y));
    for (const l of only) l.sort((x, y) => ord(x) - ord(y));
    return { shared, only };
  }, [slots, slotRows, keep]);

  // the picker columns: two, or three with a third athlete
  const shownSlots = thirdOpen ? [0, 1, 2] : [0, 1];
  const cols3 = "sm:grid-cols-2 lg:grid-cols-3";

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">Compare</h1>
        {bothPicked && (
          <div className="flex gap-2">
            <ShareButton title="Head to head — Stevens Stats" />
            {thirdOpen ? null : (
              <button
                type="button"
                onClick={() => setThirdOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-fg-muted transition-colors hover:border-(--border-hover) hover:text-fg"
              >
                <UserPlus className="h-4 w-4" aria-hidden />
                <span className="hidden sm:inline">Add athlete</span>
                <span className="sm:hidden">Add</span>
              </button>
            )}
            {!three && (
              <button
                type="button"
                onClick={() => setIds([ids[1], ids[0], null])}
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-fg-muted transition-colors hover:border-(--border-hover) hover:text-fg"
              >
                <ArrowLeftRight className="h-4 w-4" aria-hidden />
                Swap
              </button>
            )}
          </div>
        )}
      </div>

      <div className={`grid gap-4 ${thirdOpen ? cols3 : "sm:grid-cols-2"}`}>
        {shownSlots.map((i) => {
          const pick = picks[i];
          return (
            <div key={i} className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <AthleteCombobox
                    athletes={athletes}
                    value={pick}
                    exclude={ids.filter((x, j): x is number => x != null && j !== i)}
                    placeholder={["First athlete…", "Second athlete…", "Third athlete…"][i]}
                    onChange={(a) => setSlot(i, a?.athlete_id ?? null)}
                  />
                </div>
                {i === 2 && !pick && (
                  <button
                    type="button"
                    onClick={() => setThirdOpen(false)}
                    className="shrink-0 text-sm text-fg-subtle hover:text-fg"
                  >
                    Cancel
                  </button>
                )}
              </div>
              {pick && (
                <div className="border-l-2 pl-3" style={{ borderColor: SIDE[i].color }}>
                  <AthleteHeader
                    picker={pick}
                    row={slotRows[i]}
                    eventMeta={eventMeta}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!bothPicked && (
        <p className="rounded-card border border-dashed border-border px-6 py-10 text-center text-sm text-fg-muted">
          {picks[0] || picks[1]
            ? "Pick a second athlete to see them side by side."
            : "Pick two athletes to compare their bests, ranks and progression."}
        </p>
      )}

      {bothPicked && data && (
        <>
          {hasBoth && (
            <div className="segmented" role="group" aria-label="Sport">
              {SPORTS.map((o) => (
                <button key={o.value} type="button" aria-pressed={shownSport === o.value} onClick={() => setSport(o.value)}>
                  {o.label}
                </button>
              ))}
            </div>
          )}
          <HeadToHead rows={slotRows} slots={slots} shared={shared} meta={eventMeta} names={names} keep={keep} />
          <section>
            <h2 className="section-title mb-4">
              Shared events{" "}
              <span className="text-base font-normal text-fg-subtle">
                ({shared.length})
              </span>
            </h2>
            {shared.length === 0 ? (
              <p className="rounded-card border border-dashed border-border px-6 py-8 text-center text-sm text-fg-muted">
                {three ? "No two of them have" : `${names[0]} and ${names[1]} have no`} events in common.
              </p>
            ) : (
              <div className="space-y-5">
                {shared.map((ev) => {
                  const kind = markKind(ev.e);
                  const hib = eventMeta[ev.e]?.hib ?? false;
                  const there = slots.filter((i) => ev.rows[i]);
                  const best = bestSlot(ev.rows.map((r) => r?.pb), hib);
                  // the gap from the best to the next
                  const sorted = there.map((i) => ev.rows[i]!.pb).sort((x, y) => (hib ? y - x : x - y));
                  const diff = Math.abs(sorted[0] - sorted[1]);
                  return (
                    <Card key={`${ev.e}|${ev.s}`} className="p-4 sm:p-5">
                      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="font-semibold text-fg">
                          {eventMeta[ev.e]?.name ?? ev.e}
                          <span className="font-normal text-fg-muted">
                            {" · "}
                            {seasonLabel(ev.s)}
                          </span>
                        </h3>
                        {best != null && (
                          <span className="text-xs text-fg-subtle">
                            {names[best]} by{" "}
                            <span className="font-mono tabular-nums">
                              {deltaText(diff, kind, ev.s === "x")}
                            </span>
                          </span>
                        )}
                      </div>

                      <div className={`grid gap-x-6 gap-y-2 ${there.length > 2 ? "lg:grid-cols-3" : "sm:grid-cols-2"}`}>
                        {there.map((side) => {
                          const row = ev.rows[side]!;
                          return (
                            <div
                              key={side}
                              className="flex items-baseline gap-2 text-sm"
                            >
                              <span
                                className={`h-2 w-2 shrink-0 self-center rounded-full ${SIDE[side].dot}`}
                                aria-hidden
                              />
                              <span className="min-w-0 flex-1 truncate text-fg-muted">
                                {names[side]}
                              </span>
                              <span
                                className={`font-mono tabular-nums ${
                                  best === side ? "font-semibold text-fg" : "text-fg-muted"
                                }`}
                              >
                                {fmtMark(row.e, row.pb)}
                              </span>
                              <span className="w-14 shrink-0 text-right text-xs text-fg-subtle">
                                {row.r != null
                                  ? row.r === 1
                                    ? "SR"
                                    : `#${row.r}`
                                  : fmtDate(row.d)}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {ev.s === "x" && (
                        <SameCourse e={ev.e} slots={there} courses={slotRows.map((r) => r?.c)} names={names} />
                      )}

                      <div className="mt-3">
                        <CompareChart
                          eventId={ev.e}
                          eventName={eventMeta[ev.e]?.name ?? String(ev.e)}
                          series={ev.rows.map((r) => r?.p ?? null)}
                          names={names}
                        />
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {slots.some((i) => only[i].length > 0) && (
            <section>
              <h2 className="section-title mb-4">Other events</h2>
              <div className={`grid gap-4 ${three ? cols3 : "sm:grid-cols-2"}`}>
                {slots.map((side) => (
                  <div key={side}>
                    <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-fg-subtle">
                      <span
                        className={`h-2 w-2 rounded-full ${SIDE[side].dot}`}
                        aria-hidden
                      />
                      Only {names[side]}
                    </p>
                    {only[side].length === 0 ? (
                      <p className="text-sm text-fg-subtle">—</p>
                    ) : (
                      <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface-raised text-sm">
                        {only[side].map((e) => (
                          <li
                            key={`${e.e}|${e.s}`}
                            className="flex items-baseline justify-between gap-2 px-3 py-2"
                          >
                            <span className="min-w-0 truncate text-fg-muted">
                              {eventMeta[e.e]?.name ?? e.e}
                              <span className="text-fg-subtle">
                                {" · "}
                                {seasonLabel(e.s)}
                              </span>
                            </span>
                            <span className="shrink-0 font-mono tabular-nums text-fg">
                              {fmtMark(e.e, e.pb)}
                              {e.r != null && (
                                <span className="ml-1.5 text-xs text-fg-subtle">
                                  {e.r === 1 ? "SR" : `#${e.r}`}
                                </span>
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {bothPicked && !data && (
        <p className="text-center text-sm text-fg-subtle">Loading…</p>
      )}
    </div>
  );
}
