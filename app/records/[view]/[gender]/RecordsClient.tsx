"use client";

import Link from "@/components/ui/Link";
import { useRouter } from "next/navigation";
import { Trophy } from "lucide-react";
import { seasonYearOf } from "@/lib/season";
import { useClientValue } from "@/lib/useClientValue";
import type { TopTenList, TopTenEntry } from "@/lib/data";
import PageHeader from "@/components/ui/PageHeader";
import ShareButton from "@/components/ui/ShareButton";
import EmptyState from "@/components/ui/EmptyState";
import { CLUB_SURFACES, type ClubRecord } from "@/lib/clubRecords";
import { recordsHref, type RecordsGender, type RecordsView } from "@/lib/recordsPath";
import XcRecords, { type XcBoard } from "./XcRecords";

const entrySeasonYear = (e: TopTenEntry): number | null => {
  if (e.date) {
    const d = new Date(`${e.date}T00:00:00`);
    return Number.isNaN(d.getTime()) ? null : seasonYearOf(d);
  }
  return e.year ?? null;
};

type MonthStyle = "long" | "short";

const fmtDate = (iso: string, month: MonthStyle = "long"): string => {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("en-US", {
        month,
        day: "numeric",
        year: "numeric",
      });
};

// "December 4–5, 2026" / "February 28–March 1, 2026" for a multi-day entry
// ("Dec 4–5, 2026" with month "short").
const fmtDateRange = (start: string, end?: string, month: MonthStyle = "long"): string => {
  if (!end || end === start) return fmtDate(start, month);
  const a = new Date(`${start}T00:00:00`);
  const b = new Date(`${end}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return fmtDate(start, month);
  const md = (d: Date) => d.toLocaleDateString("en-US", { month, day: "numeric" });
  return a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()
    ? `${md(a)}–${b.getDate()}, ${b.getFullYear()}`
    : `${md(a)}–${fmtDate(end, month)}`;
};

// Phones get "Feb 24, 2024" so the names keep room to sit on one line.
const EntryDate = ({ start, end }: { start: string; end?: string }) => (
  <>
    <span className="sm:hidden">{fmtDateRange(start, end, "short")}</span>
    <span className="hidden sm:inline">{fmtDateRange(start, end)}</span>
  </>
);

// Names in the text colour with a faint underline: every name is a link, so
// link-blue on all of them only added a third loud colour to the board.
const athleteLink = (id: number, text: string) => (
  <Link
    href={`/athlete/${id}`}
    className="link-name text-fg"
  >
    {text}
  </Link>
);

// Marks sit centred in their column but line up on the decimal point: the
// part before it ("1:55", "21") right-aligns and the rest (".08", " pts")
// left-aligns, each in a box as wide as the list's widest (monospace, so
// 1ch = one character). Literal classes so Tailwind generates them.
const CH = ["w-0", "w-[1ch]", "w-[2ch]", "w-[3ch]", "w-[4ch]", "w-[5ch]", "w-[6ch]", "w-[7ch]", "w-[8ch]"];
const ch = (n: number) => CH[Math.min(n, CH.length - 1)];
const splitMark = (mark: string): [string, string] => {
  const m = /^([\d:]*)(.*)$/.exec(mark)!;
  return [m[1], m[2]];
};
const markWidths = (l: TopTenList) => {
  let whole = 0;
  let rest = 0;
  for (const e of l.entries) {
    const [w, r] = splitMark(e.mark);
    whole = Math.max(whole, w.length);
    rest = Math.max(rest, r.length);
  }
  return { whole: ch(whole), rest: ch(rest) };
};
const AlignedMark = ({ mark, w }: { mark: string; w: { whole: string; rest: string } }) => {
  const [whole, rest] = splitMark(mark);
  return (
    <>
      <span className={`inline-block text-right ${w.whole}`}>{whole}</span>
      <span className={`inline-block whitespace-pre text-left ${w.rest}`}>{rest}</span>
    </>
  );
};

const nameCol = (l: TopTenList, e: TopTenList["entries"][number]) => {
  if (l.relay) {
    return (
      <span className="font-sans">
        {(e.members ?? []).map((m, i) => (
          <span key={i}>
            {i > 0 && ", "}
            {m.athlete_id ? athleteLink(m.athlete_id, m.name) : m.name}
          </span>
        ))}
      </span>
    );
  }
  if (e.athlete_id) return athleteLink(e.athlete_id, e.name ?? "");
  return <span className="font-sans">{e.name}</span>;
};

// The view and gender come from the URL (/records/<view>/<gender>) so every
// combination can be linked and shared; the dropdowns navigate between them.
// The lists for this page (one gender x season) arrive as a prop from the
// server page, so the board is in the prerendered HTML: readable by search
// engines and link previews, no loading flash. The club view gets none.
export default function RecordsClient({
  view,
  gender: genderSlug,
  lists,
  builtSeasonYear,
  club,
  xc,
}: {
  view: RecordsView;
  gender: RecordsGender;
  lists: TopTenList[];
  builtSeasonYear: number;
  club: ClubRecord[]; // this gender's CPR records, holders' profile names applied
  xc?: XcBoard; // the cross country board (view "xc" only)
}) {
  const router = useRouter();
  const gender = genderSlug === "women" ? "f" : "m";
  const season = view; // "indoor" | "outdoor" | "xc" | "club" (Castle Point Racing)
  const go = (v: RecordsView, g: RecordsGender) => router.push(recordsHref(v, g), { scroll: false });

  // This/last-season row accents. The HTML carries the season of the build;
  // after hydration switch to today's, in case the page was built before a
  // new season started (no new results = no rebuild).
  const currentYear = useClientValue(() => seasonYearOf(new Date()), builtSeasonYear);

  return (
    <div>
      <PageHeader
        title={season === "club" ? "CPR Club Records" : season === "xc" ? "Cross Country Records" : "Top 10"}
        share={
          <ShareButton
            title={`${season === "club" ? "CPR club records" : season === "xc" ? "Stevens cross country records" : `Stevens all-time top 10, ${season}`} (${gender === "f" ? "women" : "men"}) — Stevens Stats`}
          />
        }
      >
        <select
          aria-label="Gender"
          className="field-select"
          value={gender}
          onChange={(e) => go(view, e.target.value === "f" ? "women" : "men")}
        >
          <option value="m">Men</option>
          <option value="f">Women</option>
        </select>
        <select
          aria-label="Season"
          className="field-select"
          value={season}
          onChange={(e) => go(e.target.value as RecordsView, genderSlug)}
        >
          <option value="indoor">Indoor</option>
          <option value="outdoor">Outdoor</option>
          <option value="xc">Cross Country</option>
          <option value="club">CPR (alumni club)</option>
        </select>
      </PageHeader>

      {season === "club" ? (
        <ClubRecords gender={gender} mine={club} />
      ) : season === "xc" && xc ? (
        <XcRecords board={xc} sex={gender} currentYear={currentYear} />
      ) : (
        <>

      <p className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-1 rounded-xs bg-brand" aria-hidden /> this season
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-1 rounded-xs bg-fg-subtle" aria-hidden /> last season
        </span>
      </p>

      {lists.length === 0 ? (
        <EmptyState icon={Trophy} title="No lists for this selection">
          Try the other gender or season.
        </EmptyState>
      ) : (
        // two boards side by side where they fit (a board is ~500px wide)
        <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-2">
          {lists.map((l) => {
            const w = markWidths(l);
            return (
            <section key={`${l.event_name}-${l.gender}-${l.season}`} className="min-w-0">
              <h2 className="mb-1 text-2xl font-bold text-brand-ink">{l.event_name}</h2>
              <div className="overflow-x-auto">
                <table className="data-table">
                  <caption className="sr-only">
                    {l.event_name} all-time top ten —{" "}
                    {l.gender === "m" ? "men" : "women"}, {l.season}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col" className="w-px text-center">
                        #
                      </th>
                      <th scope="col">Athlete</th>
                      {/* fixed from sm up, so the columns line up from one
                          event's table to the next (phones need the room) */}
                      <th scope="col" className="text-center sm:w-28">
                        Mark
                      </th>
                      <th scope="col" className="sm:w-44">
                        {l.relay ? "Year" : "Date"}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {l.entries
                      .slice()
                      .sort((a, b) => a.rank - b.rank)
                      .map((e, i) => {
                        const sy = entrySeasonYear(e);
                        const rowCls =
                          sy === currentYear
                            ? "row-current"
                            : sy === currentYear - 1
                              ? "row-prior"
                              : undefined;
                        return (
                          <tr key={i} className={rowCls}>
                            <td
                              className={`text-center ${
                                e.rank === 1 ? "font-semibold text-brand-ink" : ""
                              }`}
                            >
                              {e.rank}
                            </td>
                            <td>{nameCol(l, e)}</td>
                            <td className="whitespace-nowrap text-center font-mono tabular-nums">
                              {e.link ? (
                                <a
                                  href={e.link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-fg hover:text-brand-ink hover:underline"
                                >
                                  <AlignedMark mark={e.mark} w={w} />
                                </a>
                              ) : (
                                <AlignedMark mark={e.mark} w={w} />
                              )}
                            </td>
                            <td className="whitespace-nowrap text-fg-muted">
                              {l.relay ? e.year ?? "" : e.date ? <EntryDate start={e.date} end={e.date_end} /> : ""}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </section>
            );
          })}
        </div>
      )}
        </>
      )}
    </div>
  );
}

// ---- Castle Point Racing (alumni club) records ------------------------------
const fmtShortDate = (iso: string): string => {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

// One record per event, grouped by surface. Only what exists is shown: a
// surface with no records for this gender is left out entirely.
function ClubRecords({ gender, mine }: { gender: "m" | "f"; mine: ClubRecord[] }) {
  const sections = CLUB_SURFACES.map((s) => ({
    ...s,
    rows: mine.filter((r) => r.surface === s.key),
  })).filter((s) => s.rows.length > 0);

  return (
    <>
      <p className="mb-6 max-w-2xl text-sm text-fg-muted">
        Club records of <strong className="text-fg">Castle Point Racing</strong>, the
        Stevens alumni running club — post-collegiate marks, kept separate from the
        program&apos;s all-time lists.
      </p>
      {sections.length === 0 ? (
        <EmptyState icon={Trophy} title="No club records yet">
          Try the other gender.
        </EmptyState>
      ) : (
        <div className="space-y-8">
          {sections.map((s) => (
            <section key={s.key}>
              <h2 className="mb-1 text-2xl font-bold text-brand-ink">{s.label}</h2>
              <div className="overflow-x-auto">
                <table className="data-table">
                  <caption className="sr-only">
                    Castle Point Racing club records — {gender === "m" ? "men" : "women"},{" "}
                    {s.label.toLowerCase()}
                  </caption>
                  <thead>
                    <tr>
                      {/* w-px: Event and Mark shrink to their content so the
                          middle column gets every spare pixel */}
                      <th scope="col" className="w-px px-2 text-left sm:px-3">
                        Event
                      </th>
                      <th scope="col" className="px-2 text-left sm:px-3">
                        Athlete
                      </th>
                      <th scope="col" className="w-px px-2 text-center sm:px-3">
                        Mark
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.rows.map((r) => (
                      <tr key={`${r.surface}-${r.event}`}>
                        {/* phones: event may wrap ("Half / Marathon") and the
                            padding tightens, so the middle column gets the room */}
                        <td className="px-2 text-left font-semibold sm:whitespace-nowrap sm:px-3">
                          {r.event}
                        </td>
                        {/* race + date ride under the name: five columns
                            don't fit a phone */}
                        <td className="px-2 text-left sm:px-3">
                          {r.athlete_id ? (
                            athleteLink(r.athlete_id, r.name)
                          ) : (
                            <span className="font-sans">{r.name}</span>
                          )}
                          {/* race on its own line, date always on the next:
                              a race name only wraps if it can't fit at all */}
                          <span className="race mt-0.5 block font-sans text-xs text-fg-muted">
                            {r.race}
                          </span>
                          <span className="block whitespace-nowrap font-sans text-xs text-fg-subtle">
                            {fmtShortDate(r.date)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-2 text-center font-mono tabular-nums sm:px-3">
                          {r.mark}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
