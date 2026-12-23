// The client-fetched datasets, built from lib/data so they share its logic
// (ranks, meet identity, names, mark formatting) instead of copying it.
//
// Each is served by a static route handler (app/<name>.json/route.ts,
// `dynamic = "force-static"`), so `next build` writes it out as a plain file
// next to the pages: same URL as before (/search-index.json, ...), no runtime
// code, nothing extra in any page's JS bundle.
//
//   /search-index.json   ⌘K palette: athletes, meets, news posts, clippings,
//                        CPR club records
//   /compare-data/<id>   /compare: one athlete's best-mark lines + PBs + ranks
//                        (a file each, so a comparison fetches just its two)
//   /calendar.json       home "on this day": one headline per year per MM-DD
//                        (plus a Stute clipping from that date, if any)
//   /progression.json    /events/progression: the team's best per season
//   /athlete-list.json   the athlete picker (profile pages, /athlete)

import {
  allMeets,
  athletePickerList,
  clubRecords,
  athletes,
  events,
  parseMeetLink,
  performances,
  seasonName,
  sortedPosts,
  teamRank,
  topTen,
  type Performance,
  xcAllTime,
  xcDistances,
  xcMeets,
  xcOnlyAthletes,
  xcResultRows,
  xcResultsForAthlete,
} from "./data";
import { formatXcTime, hasXcList, xcDistanceName, xcEventId } from "./xc";
import { alumniLabel, isFormerAthlete } from "./athlete";
import { clippings, isHighlight } from "./archives";
import { formatMark, listMarkValue, markKind, ordinal } from "./format";
import { xcRunsByResult } from "./xcHome";
import { seasonYearOf } from "./season";

const eventName = new Map(events.map((e) => [e.event_id, e.event_name]));
const higherIsBetter = new Map(events.map((e) => [e.event_id, e.higher_is_better]));
const athleteById = new Map(athletes.map((a) => [a.athlete_id, a]));

const displayName = (a: { nickname: string | null; first_name: string; last_name: string }) =>
  `${a.nickname || a.first_name} ${a.last_name}`;

// "Kristopher" should find someone shown as "Kris"
const altName = (a: { nickname: string | null; first_name: string; last_name: string }) =>
  a.nickname && a.nickname.toLowerCase() !== a.first_name.toLowerCase()
    ? `${a.first_name} ${a.last_name}`
    : undefined;

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

// ---- /search-index.json ---------------------------------------------------

export const buildSearchIndex = () => {
  // Top event per athlete: most performances, ties to the lower event_id.
  const counts = new Map<number, Map<number, number>>();
  for (const p of performances) {
    let m = counts.get(p.athlete_id);
    if (!m) counts.set(p.athlete_id, (m = new Map()));
    m.set(p.event_id, (m.get(p.event_id) ?? 0) + 1);
  }
  const topEvent = (id: number): string | null => {
    const m = counts.get(id);
    if (!m) return null;
    let best: { ev: number; n: number } | null = null;
    for (const [ev, n] of m) {
      if (!best || n > best.n || (n === best.n && ev < best.ev)) best = { ev, n };
    }
    return best ? eventName.get(best.ev) ?? null : null;
  };

  const byName = (a: { last_name: string; first_name: string }, b: typeof a) =>
    a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name);

  // cross country: an XC-only runner is known by their most-raced distance
  const xcTop = (id: number): string | null => {
    const n = new Map<string, number>();
    for (const r of xcResultsForAthlete(id)) n.set(r.distance, (n.get(r.distance) ?? 0) + 1);
    const top = [...n].sort((a, b) => b[1] - a[1])[0];
    return top ? `${xcDistanceName(top[0])} XC` : null;
  };

  // The event an athlete is best known for, as the profile and Compare
  // headline it: their best all-time team rank, track or cross country (a
  // tie goes to track), with that rank; the men's 5K XC only when it's all
  // they have. Without a ranked mark: the event they've run most.
  const xcName = new Map(xcDistances().map((d) => [xcEventId(d.distance), `${xcDistanceName(d.distance)} XC`]));
  const men5k = xcEventId("5k");
  const headline = (a: { athlete_id: number; sex: string | null }): string | null => {
    const ev = compareRow(a.athlete_id)?.ev ?? [];
    const isM5k = (e: (typeof ev)[number]) => a.sex === "m" && e.e === men5k;
    const pool = ev.some((e) => !isM5k(e)) ? ev.filter((e) => !isM5k(e)) : ev;
    const top = pool
      .filter((e) => e.r != null)
      .sort((x, y) => x.r! - y.r! || Number(x.s === "x") - Number(y.s === "x") || y.p.length - x.p.length || x.e - y.e)[0];
    if (!top) return null;
    const name = top.s === "x" ? xcName.get(top.e) : eventName.get(top.e);
    return name ? `${name} · ${top.r === 1 ? "School Record" : `#${top.r} all-time`}` : null;
  };

  const athleteRows = [...athletes, ...xcOnlyAthletes()]
    .sort(
      (a, b) => Number(isFormerAthlete(a)) - Number(isFormerAthlete(b)) || byName(a, b)
    )
    .map((a) => {
      const former = isFormerAthlete(a);
      const ev = headline(a) ?? topEvent(a.athlete_id) ?? xcTop(a.athlete_id);
      // main event; alumni also get their class year; a status word for the
      // few with no results
      const sub = ev
        ? former && a.graduation_year
          ? `${ev} · Class of '${String(a.graduation_year).slice(-2)}`
          : ev
        : former
          ? alumniLabel(a)
          : "Current athlete";
      const row: { id: number; name: string; sub: string; alt?: string; alum?: 1 } = {
        id: a.athlete_id,
        name: displayName(a),
        sub,
      };
      const alt = altName(a);
      if (alt) row.alt = alt;
      if (former) row.alum = 1;
      return row;
    });

  // Distinct athletes per meet, counted over every result (allMeets() keeps
  // one row per athlete per event, which has the same athletes).
  const trackMeetRows = allMeets().map((m) => ({
    date: m.date,
    slug: m.slug,
    name: m.name,
    sub: `${shortDate(m.date)} · ${m.athlete_count} ${m.athlete_count === 1 ? "athlete" : "athletes"}`,
  }));
  // cross country meets, findable by course too ("holmdel", "van cortlandt")
  const xcMeetRows = xcMeets().map((m) => {
    const runners = new Set(
      m.races.flatMap((r) => r.runners.filter((u) => u.time != null).map((u) => u.tfrrs_id ?? u.name))
    ).size;
    const row: { date: string; slug: string; name: string; sub: string; w?: string } = {
      date: m.date,
      slug: m.slug,
      name: m.name,
      sub: `${shortDate(m.date)} · Cross country · ${m.course ?? `${runners} ${runners === 1 ? "runner" : "runners"}`}`,
    };
    // the venue (not its town: "gallo" shouldn't find Galloway, NJ meets),
    // and a championship's short name ("MAC XC" for the Middle Atlantic
    // Conference one)
    row.w = ["xc", "cross country", m.course?.split(",")[0] ?? "", m.championship?.label ?? ""].join(" ").trim();
    return row;
  });
  // newest first, as before (a stable sort keeps each list's own order on a date)
  const meetRows = [...trackMeetRows, ...xcMeetRows]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(({ date, ...r }) => (void date, r));

  const postRows = sortedPosts().map((p) => ({
    id: p.post_id,
    name: p.title,
    sub: p.subheading || (p.created_on ? shortDate(String(p.created_on).slice(0, 10)) : "News"),
  }));

  // Stute clippings: headline, year and the names in them, so "alonso" or
  // "penn relays 1929" finds them
  const clipRows = clippings().map((c) => ({
    id: c.id,
    name: c.headline,
    sub: `The Stute · ${c.year}`,
    w: c.names.map((n) => n.name).join(" "),
  }));

  // CPR club records: in here rather than passed to the palette on every page
  return { athletes: athleteRows, meets: meetRows, posts: postRows, clips: clipRows, records: clubRecords };
};

// ---- /compare-data/<id> -----------------------------------------------------

export const buildCompareData = () => {
  const byAthlete = new Map<number, Map<string, Performance[]>>();
  for (const p of performances) {
    let m = byAthlete.get(p.athlete_id);
    if (!m) byAthlete.set(p.athlete_id, (m = new Map()));
    const k = `${p.event_id}|${p.season}`;
    const arr = m.get(k);
    if (arr) arr.push(p);
    else m.set(k, [p]);
  }

  type Ev = { e: number; s: string; pb: number; d: string; r: number | null; p: [string, number][] };
  const out: {
    id: number;
    n: string;
    x: string | null;
    ev: Ev[];
    c?: [string, number, number, string][]; // XC course bests: course, event id, time, date
    h?: ([string, number, number] | [string, number, number, number])[]; // every result, for head to head: date, event id, mark, meet (index into mt)
    mt?: [string, string][]; // the meets in h: name, page slug
    alt?: string;
    f?: 1;
    gy?: number;
    st?: string;
  }[] = [];

  for (const a of [...athletes, ...xcOnlyAthletes()]) {
    const groups = byAthlete.get(a.athlete_id) ?? new Map<string, Performance[]>();
    const evOut: Ev[] = [];
    // cross country: a line per distance (season "x", a stand-in event id,
    // lib/xc.ts xcEventId), and the best on each course for same-course
    // comparisons
    const xc = xcResultsForAthlete(a.athlete_id);
    const byDistance = new Map<string, typeof xc>();
    for (const r of xc) byDistance.set(r.distance, [...(byDistance.get(r.distance) ?? []), r]);
    for (const [distance, rs] of byDistance) {
      const prog: [string, number][] = [];
      let best = Infinity;
      for (const r of [...rs].sort((x, y) => x.date.localeCompare(y.date)))
        if (r.mark < best) prog.push([r.date, (best = r.mark)]);
      const pbRow = rs.find((r) => r.is_pb)!;
      const rank =
        a.sex && hasXcList(a.sex, distance)
          ? (xcAllTime(a.sex, distance).find((x) => x.athlete_id === a.athlete_id)?.rank ?? null)
          : null;
      evOut.push({ e: xcEventId(distance), s: "x", pb: pbRow.mark, d: pbRow.date, r: rank, p: prog });
    }
    const courses: [string, number, number, string][] = xc
      .filter((r) => r.is_course_best && r.course)
      .map((r) => [r.course!, xcEventId(r.distance), r.mark, r.date]);
    for (const [key, perfs] of groups) {
      const [eventId, season] = key.split("|");
      const eid = Number(eventId);
      const hib = higherIsBetter.get(eid) ?? false;
      const sorted = [...perfs].sort((x, y) => x.date.localeCompare(y.date));
      // monotonic best-to-date line (only the marks that improved)
      const prog: [string, number][] = [];
      let best = hib ? -Infinity : Infinity;
      let pbRow: Performance | null = null;
      for (const p of sorted) {
        if (hib ? p.mark > best : p.mark < best) {
          best = p.mark;
          prog.push([p.date, p.mark]);
          pbRow = p;
        }
      }
      if (!pbRow) continue;
      evOut.push({
        e: eid,
        s: season, // "i" | "o"
        pb: pbRow.mark,
        d: pbRow.date,
        r: teamRank(a.athlete_id, eid, seasonName(season), a.sex),
        p: prog,
      });
    }
    if (evOut.length === 0) continue;
    evOut.sort((x, y) => x.e - y.e || x.s.localeCompare(y.s));

    const row: (typeof out)[number] = { id: a.athlete_id, n: displayName(a), x: a.sex, ev: evOut };
    if (courses.length) row.c = courses;
    // every mark, track and cross country, for the head-to-head count (two
    // athletes in the same event on the same day)
    const meetIdx = new Map<string, number>();
    const meetList: [string, string][] = [];
    const meetRef = (name: string, slug: string) => {
      let k = meetIdx.get(slug);
      if (k == null) meetIdx.set(slug, (k = meetList.push([name, slug]) - 1));
      return k;
    };
    type Head = NonNullable<(typeof out)[number]["h"]>[number];
    const heads: Head[] = [
      ...[...groups.values()].flat().map((p): Head => {
        const m = parseMeetLink(p.result_link); // none for a list mark
        return m ? [p.date, p.event_id, p.mark, meetRef(m.name, m.slug)] : [p.date, p.event_id, p.mark];
      }),
      ...xc.map((r): Head =>
        r.meet_slug ? [r.date, xcEventId(r.distance), r.mark, meetRef(r.meet_name, r.meet_slug)] : [r.date, xcEventId(r.distance), r.mark]
      ),
    ];
    if (heads.length) row.h = heads.sort((x, y) => x[0].localeCompare(y[0]));
    if (meetList.length) row.mt = meetList;
    const alt = altName(a);
    if (alt) row.alt = alt;
    if (isFormerAthlete(a)) {
      row.f = 1;
      if (a.graduation_year) row.gy = a.graduation_year;
      if (a.status) row.st = a.status;
    }
    out.push(row);
  }
  return out.sort((a, b) => a.n.localeCompare(b.n));
};

let _compare: Map<number, ReturnType<typeof buildCompareData>[number]> | null = null;
/** One athlete's compare row (/compare-data/<id>), or null. */
export const compareRow = (id: number) =>
  (_compare ??= new Map(buildCompareData().map((r) => [r.id, r]))).get(id) ?? null;
/** The athletes with a compare file. */
export const compareIds = () => buildCompareData().map((r) => r.id);

// ---- /calendar.json -------------------------------------------------------

export const buildCalendar = () => {
  const byDay = new Map<string, Performance[]>(); // "MM-DD"
  for (const p of performances) {
    const k = p.date.slice(5);
    const arr = byDay.get(k);
    if (arr) arr.push(p);
    else byDay.set(k, [p]);
  }

  type Row = {
    y: number;
    id: number;
    n: string;
    e: string;
    m: string;
    pb: 0 | 1;
    sr: 0 | 1;
    t10: number;
    hon?: string; // an XC honor at the race ("First Team All-Conference")
    meet: { name: string; slug: string } | null;
  };
  // an XC meet with no notable race that year: the meet and the team places
  type TeamRow = { y: number; tm: string; meet: { name: string; slug: string } };
  type CalRow = Row | TeamRow;
  // One headline per year ("on this day, N years ago" reads best as a spread
  // across the program's history): the day's most notable mark that year,
  //   school record > all-time top-10 mark > lifetime best > PB > SB; a day
  //   with nothing notable that year gets no row for it.
  const out: Record<string, CalRow[]> = {};
  const byDayYear = new Map<string, Map<number, { t: number; row: CalRow }>>();
  for (const [day, list] of byDay) {
    const byYear = new Map<number, { t: number; row: CalRow }>();
    for (const p of list) {
      const a = athleteById.get(p.athlete_id);
      if (!a) continue;
      const rank = teamRank(p.athlete_id, p.event_id, seasonName(p.season), a.sex);
      const isSR = rank === 1 && p.is_overall_best;
      // a #2-10 mark counts only when it's a genuine best, so an older, slower
      // run on the same calendar date isn't mistaken for the ranked one
      const isTop10 =
        rank != null && rank <= 10 && !isSR && (p.is_overall_best || p.is_personal_best);
      const t = isSR
        ? 0
        : isTop10
          ? 1
          : p.is_overall_best
            ? 2
            : p.is_personal_best
              ? 3
              : p.is_season_best
                ? 4
                : null;
      // a result that's none of those doesn't earn the slot (owner: a row
      // should mean something, not just that someone competed)
      if (t == null) continue;
      const year = Number(p.date.slice(0, 4));
      const cur = byYear.get(year);
      if (cur && cur.t <= t) continue;
      const meet = parseMeetLink(p.result_link);
      byYear.set(year, {
        t,
        row: {
          y: year,
          id: p.athlete_id,
          n: displayName(a),
          e: eventName.get(p.event_id) ?? String(p.event_id),
          m: formatMark(p.mark, markKind(p.event_id)),
          pb: p.is_personal_best ? 1 : 0,
          sr: isSR ? 1 : 0,
          t10: isTop10 ? rank! : 0,
          meet: meet ? { name: meet.name, slug: meet.slug } : null,
        },
      });
    }
    byDayYear.set(day, byYear);
  }

  // Cross country races compete for the same one-per-year slot, but only
  // when they mean something: a list #1 (school record at the distance), a
  // top-10 time, an honor (All-Conference, All-Region, a title...), the
  // runner's best at the distance, or a season best. A day whose races hold
  // none of those shows the meet itself, with how the teams placed.
  const xcOnly = new Map(xcOnlyAthletes().map((a) => [a.athlete_id, a]));
  // the bigger honor wins a tie: a title, All-American, All-Region, then the
  // All-Conference teams in order
  const honorTier = (h: string): number =>
    /Champion$/.test(h) ? 1.1 : /All-American/.test(h) ? 1.2 : /All-Region/.test(h) ? 1.3
      : /^First Team/.test(h) ? 1.4 : /^Second Team/.test(h) ? 1.5 : 1.6;
  const honorOf = new Map<number, string>();
  for (const m of xcMeets())
    for (const [rid, run] of xcRunsByResult(m)) if (run.honor) honorOf.set(rid, run.honor);
  for (const r of xcResultRows()) {
    const a = athleteById.get(r.athlete_id) ?? xcOnly.get(r.athlete_id);
    if (!a || r.mark == null) continue;
    const day = r.date.slice(5);
    const entry = a.sex && hasXcList(a.sex, r.distance)
      ? xcAllTime(a.sex, r.distance).find((x) => x.result.result_id === r.result_id)
      : undefined;
    const rank = entry?.rank ?? null;
    const isSR = rank === 1;
    const isTop10 = rank != null && rank <= 10 && !isSR;
    const honor = honorOf.get(r.result_id) ?? null;
    const t = isSR ? 0 : isTop10 ? 1 : honor ? honorTier(honor) : r.is_pb ? 2 : r.is_sb ? 4 : null;
    if (t == null) continue;
    const year = Number(r.date.slice(0, 4));
    const byYear = byDayYear.get(day) ?? new Map<number, { t: number; row: CalRow }>();
    byDayYear.set(day, byYear);
    const cur = byYear.get(year);
    if (cur && cur.t <= t) continue;
    byYear.set(year, {
      t,
      row: {
        y: year,
        id: r.athlete_id,
        n: displayName(a),
        e: `${xcDistanceName(r.distance)} XC`,
        m: formatXcTime(r.mark),
        pb: r.is_pb ? 1 : 0,
        sr: isSR ? 1 : 0,
        t10: isTop10 ? rank! : 0,
        ...(honor ? { hon: honor } : {}),
        meet: r.meet_slug ? { name: r.meet_name, slug: r.meet_slug } : null,
      },
    });
  }
  // the meet itself, for a year with no notable race that day
  for (const m of xcMeets()) {
    const day = m.date.slice(5);
    const year = Number(m.date.slice(0, 4));
    const byYear = byDayYear.get(day) ?? new Map<number, { t: number; row: CalRow }>();
    byDayYear.set(day, byYear);
    if (byYear.has(year)) continue;
    const teams = [...m.races.filter((r) => r.stevens?.place != null)]
      .sort((a, b) => (a.sex === "m" ? 0 : 1) - (b.sex === "m" ? 0 : 1))
      .map(
      (r) =>
        `${r.sex === "m" ? "Men" : "Women"} ${ordinal(r.stevens!.place!)} of ${r.teams.filter((x) => x.place != null).length}`
    );
    const runners = m.races.reduce((n, r) => n + r.runners.length, 0);
    byYear.set(year, {
      t: 4.5,
      row: {
        y: year,
        tm: teams.length ? [...new Set(teams)].join(" · ") : `${runners} Stevens runner${runners === 1 ? "" : "s"}`,
        meet: { name: m.name, slug: m.slug },
      },
    });
  }

  for (const [day, byYear] of byDayYear) {
    const rows = [...byYear.values()]
      .sort((a, b) => a.t - b.t || b.row.y - a.row.y) // the 6 most notable years
      .slice(0, 6)
      .sort((a, b) => b.row.y - a.row.y) // ...shown newest first
      .map((x) => x.row);
    if (rows.length) out[day] = rows;
  }

  // ...plus the day's Stute clipping, when there is one with an exact date
  // (records and championships first, then the oldest): one per day, after
  // the results, as { y, a: id, h: headline }
  const clipByDay = new Map<string, ReturnType<typeof clippings>[number]>();
  for (const c of clippings()) {
    if (c.date_confidence !== "exact" || c.date.length !== 10) continue;
    const k = c.date.slice(5);
    const cur = clipByDay.get(k);
    if (!cur || (isHighlight(c.notability) && !isHighlight(cur.notability))) clipByDay.set(k, c);
  }
  const merged = out as Record<string, (Row | { y: number; a: string; h: string })[]>;
  for (const [day, c] of clipByDay) {
    (merged[day] ??= []).push({ y: c.year, a: c.id, h: c.headline });
  }
  return merged;
};

// ---- /progression.json ----------------------------------------------------

export const buildProgression = () => {
  type YearBest = {
    y: number;
    m: number;
    id: number;
    n: string;
    d: string;
    l: string | null;
    r: number | null;
  };

  const topIdx = new Map(
    topTen
      .filter((l) => l.event_id != null && !l.relay)
      .map((l) => [`${l.event_id}|${l.gender}|${l.season}`, l])
  );

  // Chip = the all-time rank of *this result*. The list holds one entry per
  // athlete (their best), so each entry is pinned to the single row that IS
  // that mark (athlete + mark within 0.015); the date only breaks ties, since
  // the list's dates are sometimes off from TFRRS's.
  const assignRanks = (rows: YearBest[], key: string) => {
    const list = topIdx.get(key);
    if (!list) return;
    for (const e of list.entries) {
      if (e.athlete_id == null) continue;
      const want = listMarkValue(e.mark);
      const when = e.date ? Date.parse(e.date) : null;
      let best: { row: YearBest; gap: number } | null = null;
      for (const row of rows) {
        if (row.id !== e.athlete_id || Math.abs(row.m - want) > 0.015) continue;
        const gap = when == null ? 0 : Math.abs(Date.parse(row.d) - when);
        if (!best || gap < best.gap) best = { row, gap };
      }
      if (best) best.row.r = e.rank;
    }
  };

  const groups = new Map<string, Map<number, YearBest>>(); // key -> season year -> best
  for (const p of performances) {
    const a = athleteById.get(p.athlete_id);
    if (!a || !a.sex) continue;
    const key = `${p.event_id}|${a.sex}|${seasonName(p.season)}`;
    const year = seasonYearOf(new Date(`${p.date}T00:00:00`));
    const hib = higherIsBetter.get(p.event_id) ?? false;
    let byYear = groups.get(key);
    if (!byYear) groups.set(key, (byYear = new Map()));
    const cur = byYear.get(year);
    if (cur && (hib ? cur.m >= p.mark : cur.m <= p.mark)) continue;
    byYear.set(year, {
      y: year,
      m: p.mark,
      id: p.athlete_id,
      n: displayName(a),
      d: p.date,
      l: p.result_link,
      r: null,
    });
  }

  const out: Record<string, YearBest[]> = {};
  for (const [key, byYear] of groups) {
    const rows = [...byYear.values()].sort((a, b) => a.y - b.y);
    assignRanks(rows, key);
    out[key] = rows;
  }
  return out;
};

// ---- /athlete-list.json ---------------------------------------------------
// The picker's list, loaded when it's opened rather than embedded in all 558
// profile pages (it was ~80 KB of each). Same order as athletePickerList().

export type AthleteListItem = { id: number; name: string; alum: boolean };

export const buildAthleteList = (): AthleteListItem[] =>
  athletePickerList().map((a) => ({
    id: a.athlete_id,
    name: displayName(a),
    alum: isFormerAthlete(a),
  }));
