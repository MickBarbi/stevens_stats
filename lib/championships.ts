// Championship finishes and the honors they add up to: conference, regional
// and national titles, All-Americans, podiums. Built from the places on each
// result (performances.json `place` / `round`, read from the athlete's TFRRS
// "Meet Results" tab) and on each relay (relays.json). Server-only: it reads
// the data module. Client components get the finished Honors object.

import {
  getAthlete,
  parseMeetLink,
  performances,
  relayBestsFor,
  relaysForAthlete,
  teamRank,
  events,
  type Performance,
} from "./data";
import { formatMark, markKind, ordinal, shortEventName } from "./format";
import { championshipOf, ORGS, type ChampLevel, type ChampMeet } from "./champMeet";

export { championshipOf, type ChampLevel, type ChampMeet };

export type ChampFinish = {
  key: string;
  date: string;
  year: number;
  meet: ChampMeet;
  meet_slug: string | null;
  event: string; // "1500m", "4x400 Relay"
  relay: boolean;
  place: number;
  final: boolean; // false: went out in the prelims
  mark: string; // formatted
  link: string | null;
  teammates: string[]; // relay: the other legs
};

export type SchoolRecord = { event: string; season: "Indoor" | "Outdoor"; relay: boolean };

export type Honors = {
  finishes: ChampFinish[]; // every championship result with a place, newest first
  titles: ChampFinish[]; // 1st in a final
  allAmericans: ChampFinish[]; // top 8 in an NCAA final
  ncaa: ChampFinish[]; // every NCAA appearance
  schoolRecords: SchoolRecord[];
  /** One-line honors, most impressive first: "2× MAC Champion", ... */
  summary: string[];
  /** The profile's Awards list: each title, record and All-American spelled
   *  out, then the athlete's own awards (athletes.json) that don't repeat one. */
  awards: Award[];
};

export type AwardKind = "national" | "record" | "aa" | "title" | "own";
export type Award = { text: string; kind: AwardKind };

const LEVEL_ORDER: Record<ChampLevel, number> = { national: 0, region: 1, conference: 2 };

const relayShort = (e: string) =>
  e === "Distance Medley Relay" ? "DMR" : e === "Sprint Medley Relay" ? "SMR" : e;

/** "2024 MAC Outdoor 1500m Champion" */
export const finishTitle = (f: ChampFinish): string =>
  `${f.year} ${f.meet.label} ${f.event} Champion`;

/** "2025 NCAA DIII Outdoor 1500m All-American (5th)" */
const aaTitle = (f: ChampFinish): string =>
  `${f.year} ${f.meet.label} ${f.event} All-American (${ordinal(f.place)})`;

// "2024 MAC 1500m Champion" (typed by the athlete) and "2024 MAC Outdoor 1500m
// Champion" (from the results) are the same award.
const awardKey = (t: string) =>
  t
    .toLowerCase()
    .replace(/\b(indoor|outdoor|track|field|and|t&f|tf|conference|division|diii|iii)\b|&/g, " ")
    .replace(/\b(\d+)\s*m\b/g, "$1m")
    .replace(/\bmeters?\b/g, "m")
    .replace(/\bchamp(ion)?s?\b/g, "champion")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const times = (n: number, what: string) => (n > 1 ? `${n}× ${what}` : what);

/** "School Record · 1500m (Outdoor)", one line per event: "(Indoor & Outdoor)"
 *  when they hold both. */
const mergeRecords = (rs: SchoolRecord[]): string[] => {
  const by = new Map<string, Set<string>>();
  for (const r of rs) {
    if (!by.has(r.event)) by.set(r.event, new Set());
    by.get(r.event)!.add(r.season);
  }
  return [...by].map(
    ([event, seasons]) =>
      `School Record · ${event} (${seasons.size > 1 ? "Indoor & Outdoor" : [...seasons][0]})`
  );
};

const _cache = new Map<number, Honors>();

export const honorsFor = (id: number): Honors => {
  let h = _cache.get(id);
  if (!h) _cache.set(id, (h = buildHonors(id)));
  return h;
};

const eventName = new Map(events.map((e) => [e.event_id, e.event_name]));

const buildHonors = (id: number): Honors => {
  const a = getAthlete(id);
  const finishes: ChampFinish[] = [];

  // Individual: one finish per meet + event, the final over the prelims.
  const best = new Map<string, Performance>();
  for (const p of performances) {
    if (p.athlete_id !== id || p.place == null) continue;
    const ref = parseMeetLink(p.result_link);
    if (!ref || !championshipOf(ref.name, p.season)) continue;
    const k = `${ref.meetId}|${p.event_id}`;
    const cur = best.get(k);
    const isFinal = (x: Performance) => x.round !== "P";
    if (!cur || (isFinal(p) && !isFinal(cur)) || (isFinal(p) === isFinal(cur) && p.place < cur.place!))
      best.set(k, p);
  }
  for (const [k, p] of best) {
    const ref = parseMeetLink(p.result_link)!;
    finishes.push({
      key: k,
      date: p.date,
      year: Number(p.date.slice(0, 4)),
      meet: championshipOf(ref.name, p.season)!,
      meet_slug: ref.slug,
      event: shortEventName(eventName.get(p.event_id) ?? ""),
      relay: false,
      place: p.place!,
      final: p.round !== "P",
      mark: formatMark(p.mark, markKind(p.event_id)),
      link: p.result_link,
      teammates: [],
    });
  }

  // Relays: the athlete's legs, one per meet + relay (the final over prelims).
  const relayBest = new Map<string, ChampFinish>();
  for (const r of relaysForAthlete(id)) {
    if (r.place == null) continue;
    const meet = championshipOf(r.meet_name, r.season);
    if (!meet) continue;
    const final = !r.round || /^f/i.test(r.round);
    const f: ChampFinish = {
      key: `${r.meet_id}|${r.event}`,
      date: r.date,
      year: Number(r.date.slice(0, 4)),
      meet,
      meet_slug: r.meet_slug,
      event: relayShort(r.event),
      relay: true,
      place: r.place,
      final,
      mark: formatMark(r.mark, "time"),
      link: r.link,
      teammates: r.legs.filter((l) => l.athlete_id !== id).map((l) => l.name),
    };
    const cur = relayBest.get(f.key);
    if (!cur || (f.final && !cur.final) || (f.final === cur.final && f.place < cur.place))
      relayBest.set(f.key, f);
  }
  finishes.push(...relayBest.values());

  finishes.sort(
    (x, y) =>
      y.date.localeCompare(x.date) ||
      LEVEL_ORDER[x.meet.level] - LEVEL_ORDER[y.meet.level] ||
      x.place - y.place
  );

  const titles = finishes.filter((f) => f.final && f.place === 1);
  const ncaa = finishes.filter((f) => f.meet.level === "national");
  const allAmericans = ncaa.filter((f) => f.final && f.place <= 8);

  // School records: #1 on an all-time list (individual), or a relay team
  // that is #1 on its list.
  const schoolRecords: SchoolRecord[] = [];
  if (a?.sex) {
    const seen = new Set<number>();
    for (const p of performances) {
      if (p.athlete_id !== id || seen.has(p.event_id)) continue;
      seen.add(p.event_id);
      for (const season of ["indoor", "outdoor"] as const)
        if (teamRank(id, p.event_id, season, a.sex) === 1)
          schoolRecords.push({
            event: shortEventName(eventName.get(p.event_id) ?? ""),
            season: season === "indoor" ? "Indoor" : "Outdoor",
            relay: false,
          });
    }
  }
  for (const b of relayBestsFor(id))
    for (const s of b.seasons)
      if (s.rank === 1 && !s.pending)
        schoolRecords.push({
          event: relayShort(b.event),
          season: s.season === "indoor" ? "Indoor" : "Outdoor",
          relay: true,
        });

  // The summary: national titles, school records, All-Americans, other titles
  // by organisation, NCAA appearances.
  const summary: string[] = [];
  const natTitles = titles.filter((t) => t.meet.level === "national");
  if (natTitles.length) summary.push(times(natTitles.length, "National Champion"));
  if (schoolRecords.length)
    summary.push(
      schoolRecords.length > 1
        ? `${schoolRecords.length}× School Record Holder`
        : `School Record Holder · ${schoolRecords[0].event}`
    );
  if (allAmericans.length) summary.push(times(allAmericans.length, "All-American"));
  const byOrg = new Map<string, number>();
  for (const t of titles)
    if (t.meet.level !== "national") byOrg.set(t.meet.org, (byOrg.get(t.meet.org) ?? 0) + 1);
  for (const [org, n] of [...byOrg].sort(
    (x, y) =>
      LEVEL_ORDER[ORGS.find((o) => o.org === y[0])!.level] -
        LEVEL_ORDER[ORGS.find((o) => o.org === x[0])!.level] || y[1] - x[1]
  ))
    summary.push(times(n, `${org} Champion`));
  if (ncaa.length && !allAmericans.length) {
    const meets = new Set(ncaa.map((f) => `${f.year}${f.meet.label}`)).size;
    summary.push(times(meets, "NCAA Qualifier"));
  }

  const awards: Award[] = [
    ...titles.filter((t) => t.meet.level === "national").map((t) => ({ text: finishTitle(t), kind: "national" as const })),
    ...mergeRecords(schoolRecords).map((text) => ({ text, kind: "record" as const })),
    ...allAmericans.filter((f) => f.place > 1).map((f) => ({ text: aaTitle(f), kind: "aa" as const })),
    ...titles.filter((t) => t.meet.level !== "national").map((t) => ({ text: finishTitle(t), kind: "title" as const })),
  ];
  const have = new Set(awards.map((x) => awardKey(x.text)));
  for (const own of a?.awards ?? []) {
    if (have.has(awardKey(own))) continue;
    // "3x MAC Champion": already said by the titles when they add up to it
    const n = own.match(/^(\d+)\s*[x×]\s*(.+?)\s+champ(ion)?s?$/i);
    if (n && (byOrg.get(ORGS.find((o) => o.re.test(n[2]))?.org ?? "") ?? 0) >= Number(n[1])) continue;
    awards.push({ text: own, kind: "own" });
  }

  return { finishes, titles, allAmericans, ncaa, schoolRecords, summary, awards };
};

export type CardHonor = { kind: "national" | "record" | "aa" | "title" | "ncaa"; text: string };

/** The share card's honor lines, best first (at most `max`): a single title
 *  spelled out ("2024 MAC Outdoor 1500m Champion"), several counted
 *  ("3× MAC Champion"). */
export const cardHonors = (h: Honors, max = 3): CardHonor[] => {
  const out: CardHonor[] = [];
  const nat = h.titles.filter((t) => t.meet.level === "national");
  if (nat.length === 1) out.push({ kind: "national", text: finishTitle(nat[0]) });
  else if (nat.length > 1) out.push({ kind: "national", text: `${nat.length}× National Champion` });

  const recEvents = [...new Set(h.schoolRecords.map((r) => r.event))];
  if (recEvents.length === 1) out.push({ kind: "record", text: `School Record · ${recEvents[0]}` });
  else if (recEvents.length === 2)
    out.push({ kind: "record", text: `School Records · ${recEvents[0]} & ${recEvents[1]}` });
  else if (recEvents.length > 2)
    out.push({ kind: "record", text: `School Records in ${recEvents.length} events` });

  const aa = h.allAmericans.filter((f) => f.place > 1);
  if (aa.length === 1)
    out.push({ kind: "aa", text: `${aa[0].year} All-American · ${aa[0].event}` });
  else if (aa.length > 1) out.push({ kind: "aa", text: `${aa.length}× All-American` });

  const ncaa: CardHonor[] = [];
  if (h.ncaa.length && !h.allAmericans.length) {
    const first = [...h.ncaa].sort((x, y) => x.date.localeCompare(y.date))[0];
    const n = new Set(h.ncaa.map((f) => `${f.year}${f.meet.label}`)).size;
    ncaa.push({
      kind: "ncaa",
      text: n > 1 ? `${n}× NCAA Qualifier` : `${first.year} NCAA Qualifier · ${first.event}`,
    });
  }

  // Titles fill the lines left: spelled out when they fit (individual events
  // first), counted per conference when they don't.
  const others = h.titles
    .filter((t) => t.meet.level !== "national")
    .sort((x, y) => Number(x.relay) - Number(y.relay) || y.date.localeCompare(x.date));
  const slots = Math.max(1, max - out.length - ncaa.length);
  if (others.length <= slots) out.push(...others.map((t) => ({ kind: "title" as const, text: finishTitle(t) })));
  else {
    const byOrg = new Map<string, ChampFinish[]>();
    for (const t of others) byOrg.set(t.meet.org, [...(byOrg.get(t.meet.org) ?? []), t]);
    for (const [org, ts] of [...byOrg].sort((x, y) => y[1].length - x[1].length))
      out.push({
        kind: "title",
        text: ts.length === 1 ? finishTitle(ts[0]) : `${ts.length}× ${org} Champion`,
      });
  }
  out.push(...ncaa);
  return out.slice(0, max);
};
