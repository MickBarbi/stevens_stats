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
  /** The honors row, most impressive first: "School Record Holder · 1500m",
   *  "2024 MAC Outdoor 1500m Champion", "11× Empire 8 Champion", ... */
  summary: HonorLine[];
  /** The profile's Awards list: each title, record and All-American spelled
   *  out, then the athlete's own awards (athletes.json) that don't repeat one. */
  awards: Award[];
};

export type HonorLine = { kind: "national" | "record" | "aa" | "title" | "ncaa"; text: string };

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

const ts0 = (e: [string, ChampFinish[]]) => e[1][0];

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

  // The honors row (and the share card, which shows its first lines): one
  // line per kind, most impressive first. A line spells its honor out when
  // there are one or two ("2024 MAC Outdoor 1500m Champion") and counts them
  // when there are more ("11× Empire 8 Champion"); only what a line counts is
  // spelled out again in Awards, so nothing is said twice.
  const summary: HonorLine[] = [];
  const awards: Award[] = [];
  const add = (kind: HonorLine["kind"], text: string) => summary.push({ kind, text });

  const natTitles = titles.filter((t) => t.meet.level === "national");
  if (natTitles.length <= 2) natTitles.forEach((t) => add("national", finishTitle(t)));
  else {
    add("national", `${natTitles.length}× National Champion`);
    awards.push(...natTitles.map((t) => ({ text: finishTitle(t), kind: "national" as const })));
  }

  // school records count once per event (indoor and outdoor are one record)
  const recEvents = [...new Set(schoolRecords.map((r) => r.event))];
  if (recEvents.length > 0 && recEvents.length <= 2)
    add("record", `School Record Holder · ${recEvents.join(" & ")}`);
  else if (recEvents.length > 2) {
    add("record", `School Record Holder · ${recEvents.length} events`);
    awards.push(...mergeRecords(schoolRecords).map((text) => ({ text, kind: "record" as const })));
  }

  // every top-8 NCAA final, titles included; a lone All-American that's
  // also the title needs no line of its own
  const aaOnly = allAmericans.filter((f) => f.place > 1);
  if (allAmericans.length === 1 && aaOnly.length === 1) add("aa", aaTitle(aaOnly[0]));
  else if (allAmericans.length > 1) {
    add("aa", `${allAmericans.length}× All-American`);
    awards.push(...aaOnly.map((f) => ({ text: aaTitle(f), kind: "aa" as const })));
  }

  const others = titles
    .filter((t) => t.meet.level !== "national")
    .sort((x, y) => Number(x.relay) - Number(y.relay) || y.date.localeCompare(x.date));
  const byOrg = new Map<string, ChampFinish[]>();
  for (const t of others) byOrg.set(t.meet.org, [...(byOrg.get(t.meet.org) ?? []), t]);
  if (others.length <= 2) others.forEach((t) => add("title", finishTitle(t)));
  else
    for (const [org, ts] of [...byOrg].sort(
      (x, y) =>
        LEVEL_ORDER[ts0(x).meet.level] - LEVEL_ORDER[ts0(y).meet.level] || y[1].length - x[1].length
    )) {
      if (ts.length === 1) add("title", finishTitle(ts[0]));
      else {
        add("title", `${ts.length}× ${org} Champion`);
        awards.push(...ts.map((t) => ({ text: finishTitle(t), kind: "title" as const })));
      }
    }

  if (ncaa.length && !allAmericans.length) {
    const first = [...ncaa].sort((x, y) => x.date.localeCompare(y.date))[0];
    const n = new Set(ncaa.map((f) => `${f.year}${f.meet.label}`)).size;
    add("ncaa", n > 1 ? `${n}× NCAA Qualifier` : `${first.year} NCAA Qualifier · ${first.event}`);
  }

  // the athlete's own awards, unless the results already say them
  const said = new Set(
    [...summary.map((x) => x.text), ...awards.map((x) => x.text), ...titles.map(finishTitle)].map(awardKey)
  );
  for (const own of a?.awards ?? []) {
    if (said.has(awardKey(own))) continue;
    // "3x MAC Champion": already said by the titles when they add up to it
    const n = own.match(/^(\d+)\s*[x×]\s*(.+?)\s+champ(ion)?s?$/i);
    const org = ORGS.find((o) => n && o.re.test(n[2]))?.org;
    if (n && org && (byOrg.get(org)?.length ?? 0) >= Number(n[1])) continue;
    awards.push({ text: own, kind: "own" });
  }

  return { finishes, titles, allAmericans, ncaa, schoolRecords, summary, awards };
};

/** The share card's honor lines: the first `max` lines of the profile's
 *  honors row, word for word. */
export const cardHonors = (h: Honors, max = 3): HonorLine[] => h.summary.slice(0, max);
