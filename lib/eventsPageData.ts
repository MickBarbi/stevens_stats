// The Events page's leaderboards, packed for the trip to the browser and
// unpacked there into the exact shape the page reads (LeaderboardEvent[]):
//
// - each athlete's name and sex once, not on every event row they appear in
//   (362 rows, 77 athletes);
// - the banked / flat split only for events that have a separate banked
//   standard, the only place the page reads it;
// - result links without the "https://www.tfrrs.org/results/" every one of
//   them starts with.
//
// Nothing the page shows changes; it's the same data, sent once.
import type { BestCell, LeaderboardEvent, LeaderboardRow, QualifyingStandard } from "@/lib/data";

const TFRRS = "https://www.tfrrs.org/results/";

type Person = Pick<LeaderboardRow, "first_name" | "last_name" | "nickname" | "sex">;
type PackedRow = Omit<LeaderboardRow, keyof Person>;
type PackedEvent = Omit<LeaderboardEvent, "rows"> & { rows: PackedRow[] };

export type EventsPageData = {
  events: PackedEvent[];
  athletes: Record<number, Person>;
};

/** Rewrites every cell's link with `link`, one new object per original cell,
 *  so a cell shared between fields (a PB that's also the season best) stays
 *  shared and is still sent once. */
const cellMapper = (link: (l: string) => string) => {
  const seen = new Map<NonNullable<BestCell>, NonNullable<BestCell>>();
  return (c: BestCell): BestCell => {
    if (!c) return null;
    let out = seen.get(c);
    if (!out) {
      out = { ...c, result_link: c.result_link && link(c.result_link) };
      seen.set(c, out);
    }
    return out;
  };
};

const mapRowCells = <R extends PackedRow>(r: R, cell: (c: BestCell) => BestCell): R => ({
  ...r,
  indoor_best: cell(r.indoor_best),
  outdoor_best: cell(r.outdoor_best),
  indoor_season_best: cell(r.indoor_season_best),
  outdoor_season_best: cell(r.outdoor_season_best),
  personal_best: cell(r.personal_best),
  indoor_split: r.indoor_split && {
    flat: cell(r.indoor_split.flat),
    banked: cell(r.indoor_split.banked),
    season_flat: cell(r.indoor_split.season_flat),
    season_banked: cell(r.indoor_split.season_banked),
  },
});

export function packEventsPage(
  events: LeaderboardEvent[],
  standards: QualifyingStandard[]
): EventsPageData {
  const bankedStd = new Set(
    standards
      .filter((s) => s.mac_banked_standard != null || s.aartfc_banked_standard != null)
      .map((s) => s.event_id)
  );
  const cell = cellMapper((l) => (l.startsWith(TFRRS) ? l.slice(TFRRS.length) : l));
  const athletes: EventsPageData["athletes"] = {};
  return {
    athletes,
    events: events.map(({ rows, ...e }) => ({
      ...e,
      rows: rows.map(({ first_name, last_name, nickname, sex, ...r }) => {
        athletes[r.athlete_id] ??= { first_name, last_name, nickname, sex };
        return mapRowCells(
          { ...r, indoor_split: bankedStd.has(e.event_id) ? r.indoor_split : null },
          cell
        );
      }),
    })),
  };
}

export function unpackEventsPage(data: EventsPageData): LeaderboardEvent[] {
  const cell = cellMapper((l) => (/^https?:/.test(l) ? l : TFRRS + l));
  return data.events.map((e) => ({
    ...e,
    rows: e.rows.map((r) => ({ ...data.athletes[r.athlete_id], ...mapRowCells(r, cell) })),
  }));
}
