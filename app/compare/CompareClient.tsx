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
import { ArrowLeftRight, ChevronsUpDown, Search, X } from "lucide-react";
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

const SIDE = [
  { key: "a", color: "var(--brand)", dot: "bg-brand" },
  { key: "b", color: "var(--link)", dot: "bg-(--link)" },
] as const;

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
  exclude: number | null;
  onChange: (a: PickerAthlete | null) => void;
  placeholder: string;
}) {
  const [query, setQuery] = useState("");
  const label = (a: PickerAthlete) =>
    `${a.nickname ? a.nickname : a.first_name} ${a.last_name}`;

  const options = useMemo(() => {
    const q = fold(query.trim());
    const pool = athletes.filter((a) => a.athlete_id !== exclude);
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

// ---- cross country: same-course times -------------------------------------

/** Courses differ, so a distance's times across all courses aren't like for
 *  like: the courses both ran at this distance, each one's best there. */
function SameCourse({
  e,
  a,
  b,
  names,
}: {
  e: number;
  a: Row["c"];
  b: Row["c"];
  names: [string, string];
}) {
  const [all, setAll] = useState(false);
  const bOn = new Map((b ?? []).filter((x) => x[1] === e).map((x) => [x[0], x]));
  // the most recently raced first (either runner's best there)
  const both = (a ?? [])
    .filter((x) => x[1] === e && bOn.has(x[0]))
    .map((x) => {
      const y = bOn.get(x[0])!;
      return { course: x[0], a: x[2], b: y[2], last: x[3] > y[3] ? x[3] : y[3] };
    })
    .sort((x, y) => y.last.localeCompare(x.last));
  const shown = all ? both : both.slice(0, COURSES_SHOWN);
  return (
    <div className="mt-3 text-sm">
      <p className="text-xs text-fg-subtle">
        Bests above are on any course; courses differ.
        {both.length > 0 ? " On the same course:" : " They haven't raced this distance on the same course."}
      </p>
      {both.length > 0 && (
        <ul className="mt-1.5 divide-y divide-border overflow-hidden rounded-md border border-border">
          {shown.map((c) => {
            const aBetter = c.a < c.b;
            return (
              <li key={c.course} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3 py-1.5">
                <span className="min-w-0 flex-1 text-fg-muted" title={c.course}>
                  {/* phones: the course without its town */}
                  <span className="sm:hidden">{c.course.split(",")[0]}</span>
                  <span className="hidden sm:inline">{c.course}</span>
                </span>
                {[c.a, c.b].map((t, i) => (
                  <span key={i} className="inline-flex items-baseline gap-1.5">
                    <span className={`h-2 w-2 shrink-0 self-center rounded-full ${SIDE[i].dot}`} aria-hidden />
                    <span
                      className={`font-mono tabular-nums ${
                        (i === 0 ? aBetter : !aBetter && c.a !== c.b) ? "font-semibold text-fg" : "text-fg-muted"
                      }`}
                      title={names[i]}
                    >
                      {formatXcTime(t)}
                    </span>
                  </span>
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
  a: number;
  b: number;
  winner: 0 | 1 | null;
  meet: [string, string] | null; // name, page slug
};

/** Every time the two were in the same event on the same day (each one's
 *  best mark there that day), and who was better. */
const meetings = (a: Row, b: Row, meta: EventMeta): Meeting[] => {
  const hib = (e: number) => meta[e]?.hib ?? false;
  const bestOf = (r: Row) => {
    const m = new Map<string, number>();
    const meet = new Map<string, [string, string]>();
    for (const [d, e, v, mi] of r.h ?? []) {
      const k = `${d}|${e}`;
      const cur = m.get(k);
      if (cur == null || (hib(e) ? v > cur : v < cur)) m.set(k, v);
      if (mi != null && r.mt?.[mi] && !meet.has(k)) meet.set(k, r.mt[mi]);
    }
    return Object.assign(m, { meet });
  };
  const am = bestOf(a);
  const bm = bestOf(b);
  const out: Meeting[] = [];
  for (const [k, av] of am) {
    const bv = bm.get(k);
    if (bv == null) continue;
    const [date, e] = [k.slice(0, 10), Number(k.slice(11))];
    const winner = av === bv ? null : (hib(e) ? av > bv : av < bv) ? 0 : 1;
    out.push({ date, e, a: av, b: bv, winner, meet: am.meet.get(k) ?? bm.meet.get(k) ?? null });
  }
  return out.sort((x, y) => y.date.localeCompare(x.date));
};

/** A big "12 – 3" with the names under, the side colours on the numbers. */
function Tally({ title, note, a, b, ties, names }: {
  title: string;
  note: string;
  a: number;
  b: number;
  ties: number;
  names: [string, string];
}) {
  return (
    // centred in its column on wider screens
    <div className="sm:text-center">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-fg-muted">{title}</h3>
      <p className="mt-1 flex items-baseline gap-3 font-mono text-4xl font-bold tabular-nums sm:justify-center">
        <span style={{ color: SIDE[0].color }}>{a}</span>
        <span className="text-2xl text-fg-subtle">–</span>
        <span style={{ color: SIDE[1].color }}>{b}</span>
        {ties > 0 && <span className="font-sans text-sm font-normal text-fg-subtle">{ties} tied</span>}
      </p>
      <p className="mt-1 text-sm text-fg-muted">
        {a === b ? "Even" : `${names[a > b ? 0 : 1]} leads`} · {note}
      </p>
    </div>
  );
}

function HeadToHead({ a, b, shared, meta, names, keep }: {
  a: Row;
  b: Row;
  shared: { a: EvRow; b: EvRow }[];
  meta: EventMeta;
  names: [string, string];
  keep: (e: number) => boolean; // the sport toggle
}) {
  const [open, setOpen] = useState(false);
  const races = useMemo(() => meetings(a, b, meta).filter((r) => keep(r.e)), [a, b, meta, keep]);
  const count = (xs: (0 | 1 | null)[]) => [xs.filter((w) => w === 0).length, xs.filter((w) => w === 1).length, xs.filter((w) => w == null).length];
  const [ra, rb, rt] = count(races.map((r) => r.winner));
  // personal bests: in each shared event, whose is better
  const [pa, pb, pt] = count(
    shared.map(({ a: x, b: y }) => {
      if (x.pb === y.pb) return null;
      const hib = meta[x.e]?.hib ?? false;
      return (hib ? x.pb > y.pb : x.pb < y.pb) ? 0 : 1;
    })
  );
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  return (
    <Card className="p-5">
      <div className="grid gap-6 sm:grid-cols-2">
        {races.length > 0 ? (
          <Tally
            title="Head to head"
            note={`${plural(races.length, "race")} against each other`}
            a={ra}
            b={rb}
            ties={rt}
            names={names}
          />
        ) : (
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-fg-muted">Head to head</h3>
            <p className="mt-2 text-sm text-fg-muted">They haven&apos;t raced the same event on the same day.</p>
          </div>
        )}
        {shared.length > 0 && (
          <Tally
            title="Personal bests"
            note={`the better PB in ${plural(shared.length, "shared event")}`}
            a={pa}
            b={pb}
            ties={pt}
            names={names}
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
                  className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 rounded-md border border-border border-l-4 px-3 py-1.5"
                  style={
                    r.winner == null
                      ? undefined
                      : {
                          borderLeftColor: SIDE[r.winner].color,
                          backgroundColor: `color-mix(in srgb, ${SIDE[r.winner].color} 9%, transparent)`,
                        }
                  }
                >
                  <span className="min-w-0">
                    <span className="block text-xs text-fg-subtle">{dayDate(r.date)}</span>
                    <span className="block truncate font-medium text-fg">{meta[r.e]?.name ?? r.e}</span>
                  </span>
                  {[r.a, r.b].map((v, i) => (
                    <span key={i} className="inline-flex items-baseline justify-end gap-1.5">
                      <span className={`h-2 w-2 shrink-0 self-center rounded-full ${SIDE[i].dot}`} aria-hidden />
                      <span
                        className={`font-mono tabular-nums ${r.winner === i ? "font-semibold text-fg" : "text-fg-muted"}`}
                        title={names[i]}
                      >
                        {fmtMark(r.e, v)}
                      </span>
                    </span>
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
  const [aId, setAId] = useState<number | null>(() => numOrNull(params.get("a")));
  const [bId, setBId] = useState<number | null>(() => numOrNull(params.get("b")));

  const requested = useRef(new Set<number>());
  useEffect(() => {
    for (const id of [aId, bId]) {
      if (id == null || requested.current.has(id)) continue;
      requested.current.add(id);
      fetch(`/compare-data/${id}`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((row: Row | null) => setRows((m) => new Map(m).set(id, row)));
    }
  }, [aId, bId]);

  const pickerById = useMemo(
    () => new Map(athletes.map((a) => [a.athlete_id, a])),
    [athletes]
  );
  const rowById = useMemo(
    () => new Map([...rows].filter((e): e is [number, Row] => e[1] != null)),
    [rows]
  );
  // both picked athletes' files are in (a missing one counts: no results)
  const data = aId != null && bId != null && rows.has(aId) && rows.has(bId);

  const setPair = useCallback(
    (na: number | null, nb: number | null) => {
      setAId(na);
      setBId(nb);
      const q = new URLSearchParams();
      if (na) q.set("a", String(na));
      if (nb) q.set("b", String(nb));
      router.replace(q.toString() ? `/compare?${q}` : "/compare", {
        scroll: false,
      });
    },
    [router]
  );

  const aPick = aId != null ? pickerById.get(aId) ?? null : null;
  const bPick = bId != null ? pickerById.get(bId) ?? null : null;
  const aRow = aId != null ? rowById.get(aId) : undefined;
  const bRow = bId != null ? rowById.get(bId) : undefined;

  const names: [string, string] = [
    aPick ? `${aPick.nickname ?? aPick.first_name} ${aPick.last_name}` : "A",
    bPick ? `${bPick.nickname ?? bPick.first_name} ${bPick.last_name}` : "B",
  ];

  // Track / XC / All: which events, races and tallies show. Offered when
  // the pair has both sports between them.
  const [sport, setSport] = useState<Sport>("all");
  const hasBoth = useMemo(() => {
    const ev = [...(aRow?.ev ?? []), ...(bRow?.ev ?? [])];
    return ev.some((e) => e.s === "x") && ev.some((e) => e.s !== "x");
  }, [aRow, bRow]);
  const shownSport: Sport = hasBoth ? sport : "all";
  const keep = useCallback(
    (e: number) => shownSport === "all" || (shownSport === "xc") === isXcEventId(e),
    [shownSport]
  );

  // shared vs unique events, keyed by `${event_id}|${season}`
  const { shared, onlyA, onlyB } = useMemo(() => {
    const key = (e: EvRow) => `${e.e}|${e.s}`;
    const aMap = new Map((aRow?.ev ?? []).filter((e) => keep(e.e)).map((e) => [key(e), e]));
    const bMap = new Map((bRow?.ev ?? []).filter((e) => keep(e.e)).map((e) => [key(e), e]));
    const shared: { a: EvRow; b: EvRow }[] = [];
    const onlyA: EvRow[] = [];
    const onlyB: EvRow[] = [];
    for (const [k, e] of aMap) {
      const be = bMap.get(k);
      if (be) shared.push({ a: e, b: be });
      else onlyA.push(e);
    }
    for (const [k, e] of bMap) if (!aMap.has(k)) onlyB.push(e);
    // track by event, indoor before outdoor; cross country after it (before
    // it through the fall), 8K, 6K, 5K, then the rest
    const xcBase = inXcSeason() ? -1e7 : 1e7;
    const ord = (e: EvRow) => (e.s === "x" ? xcBase + xcOrd(e.e) : e.e * 2 + (e.s === "i" ? 0 : 1));
    shared.sort((x, y) => ord(x.a) - ord(y.a));
    onlyA.sort((x, y) => ord(x) - ord(y));
    onlyB.sort((x, y) => ord(x) - ord(y));
    return { shared, onlyA, onlyB };
  }, [aRow, bRow, keep]);

  const bothPicked = aPick && bPick;

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">Compare</h1>
        {bothPicked && (
          <div className="flex gap-2">
            <ShareButton title="Head to head — Stevens Stats" />
            <button
              type="button"
              onClick={() => setPair(bId, aId)}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-fg-muted transition-colors hover:border-(--border-hover) hover:text-fg"
            >
              <ArrowLeftRight className="h-4 w-4" aria-hidden />
              Swap
            </button>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {([["a", aId, aPick], ["b", bId, bPick]] as const).map(
          ([side, id, pick]) => (
            <div key={side} className="space-y-3">
              <AthleteCombobox
                athletes={athletes}
                value={pick}
                exclude={side === "a" ? bId : aId}
                placeholder={side === "a" ? "First athlete…" : "Second athlete…"}
                onChange={(a) =>
                  side === "a"
                    ? setPair(a?.athlete_id ?? null, bId)
                    : setPair(aId, a?.athlete_id ?? null)
                }
              />
              {pick && (
                <div className="border-l-2 pl-3" style={{ borderColor: SIDE[side === "a" ? 0 : 1].color }}>
                  <AthleteHeader
                    picker={pick}
                    row={id != null ? rowById.get(id) : undefined}
                    eventMeta={eventMeta}
                  />
                </div>
              )}
            </div>
          )
        )}
      </div>

      {!bothPicked && (
        <p className="rounded-card border border-dashed border-border px-6 py-10 text-center text-sm text-fg-muted">
          {aPick || bPick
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
          {aRow && bRow && (
            <HeadToHead a={aRow} b={bRow} shared={shared} meta={eventMeta} names={names} keep={keep} />
          )}
          <section>
            <h2 className="section-title mb-4">
              Shared events{" "}
              <span className="text-base font-normal text-fg-subtle">
                ({shared.length})
              </span>
            </h2>
            {shared.length === 0 ? (
              <p className="rounded-card border border-dashed border-border px-6 py-8 text-center text-sm text-fg-muted">
                {names[0]} and {names[1]} have no events in common.
              </p>
            ) : (
              <div className="space-y-5">
                {shared.map(({ a, b }) => {
                  const kind = markKind(a.e);
                  const hib = eventMeta[a.e]?.hib ?? false;
                  const aBetter = hib ? a.pb > b.pb : a.pb < b.pb;
                  const diff = Math.abs(a.pb - b.pb);
                  return (
                    <Card key={`${a.e}|${a.s}`} className="p-4 sm:p-5">
                      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="font-semibold text-fg">
                          {eventMeta[a.e]?.name ?? a.e}
                          <span className="font-normal text-fg-muted">
                            {" · "}
                            {seasonLabel(a.s)}
                          </span>
                        </h3>
                        {diff > 0 && (
                          <span className="text-xs text-fg-subtle">
                            {aBetter ? names[0] : names[1]} by{" "}
                            <span className="font-mono tabular-nums">
                              {deltaText(diff, kind, a.s === "x")}
                            </span>
                          </span>
                        )}
                      </div>

                      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                        {[
                          { side: 0 as const, row: a },
                          { side: 1 as const, row: b },
                        ].map(({ side, row }) => {
                          const best =
                            side === 0 ? aBetter : !aBetter && diff > 0;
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
                                  best ? "font-semibold text-fg" : "text-fg-muted"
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

                      {a.s === "x" && (
                        <SameCourse e={a.e} a={aRow?.c} b={bRow?.c} names={names} />
                      )}

                      <div className="mt-3">
                        <CompareChart
                          eventId={a.e}
                          eventName={eventMeta[a.e]?.name ?? String(a.e)}
                          a={a.p}
                          b={b.p}
                          names={names}
                        />
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {(onlyA.length > 0 || onlyB.length > 0) && (
            <section>
              <h2 className="section-title mb-4">Other events</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  { side: 0 as const, list: onlyA, who: names[0] },
                  { side: 1 as const, list: onlyB, who: names[1] },
                ].map(({ side, list, who }) => (
                  <div key={side}>
                    <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-fg-subtle">
                      <span
                        className={`h-2 w-2 rounded-full ${SIDE[side].dot}`}
                        aria-hidden
                      />
                      Only {who}
                    </p>
                    {list.length === 0 ? (
                      <p className="text-sm text-fg-subtle">—</p>
                    ) : (
                      <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface-raised text-sm">
                        {list.map((e) => (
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
