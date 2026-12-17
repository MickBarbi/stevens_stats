"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Trophy } from "lucide-react";
import { seasonYearOf } from "@/lib/season";
import type { TopTenList, TopTenEntry } from "@/lib/data";
import PageHeader from "@/components/ui/PageHeader";
import EmptyState from "@/components/ui/EmptyState";
import { clubRecords, CLUB_SURFACES } from "@/lib/clubRecords";
import { recordsHref, type RecordsGender, type RecordsView } from "@/lib/recordsPath";

const CURRENT_SEASON_YEAR = seasonYearOf(new Date());

// public/top10.json — built by scripts/gen-top10.mjs. Used to be passed in
// as a page prop (the whole 216 KB board, serialized into every visit's page
// payload, even though only one gender/season slice is ever shown); fetched
// lazily instead, like the site's other client-only datasets.
let cache: TopTenList[] | null = null;
async function loadData(): Promise<TopTenList[]> {
  if (cache) return cache;
  const res = await fetch("/top10.json");
  cache = await res.json();
  return cache!;
}

const entrySeasonYear = (e: TopTenEntry): number | null => {
  if (e.date) {
    const d = new Date(`${e.date}T00:00:00`);
    return Number.isNaN(d.getTime()) ? null : seasonYearOf(d);
  }
  return e.year ?? null;
};

const fmtDate = (iso: string): string => {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      });
};

// "December 4–5, 2026" / "Feb 28–March 1, 2026" for a multi-day entry.
const fmtDateRange = (start: string, end?: string): string => {
  if (!end || end === start) return fmtDate(start);
  const a = new Date(`${start}T00:00:00`);
  const b = new Date(`${end}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return fmtDate(start);
  const md = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric" });
  return a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()
    ? `${md(a)}–${b.getDate()}, ${b.getFullYear()}`
    : `${md(a)}–${fmtDate(end)}`;
};

// `!font-sans` beats `.data-table a { font-mono }` (equal specificity, so the
// utility needs the bang) — names read as names, not monospaced marks.
const athleteLink = (id: number, text: string) => (
  <Link href={`/athlete/${id}`} className="!font-sans text-link hover:underline">
    {text}
  </Link>
);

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
export default function RecordsClient({
  view,
  gender: genderSlug,
}: {
  view: RecordsView;
  gender: RecordsGender;
}) {
  const router = useRouter();
  const gender = genderSlug === "women" ? "f" : "m";
  const season = view; // "indoor" | "outdoor" | "club" (Castle Point Racing)
  const go = (v: RecordsView, g: RecordsGender) => router.push(recordsHref(v, g), { scroll: false });
  const [lists, setLists] = useState<TopTenList[] | null>(null);

  useEffect(() => {
    let live = true;
    loadData().then((d) => live && setLists(d));
    return () => {
      live = false;
    };
  }, []);

  const visible = (lists ?? [])
    .filter((l) => l.gender === gender && l.season === season)
    .sort(
      (a, b) =>
        Number(a.relay) - Number(b.relay) || (a.event_id ?? 999) - (b.event_id ?? 999)
    );

  return (
    <div>
      <PageHeader title={season === "club" ? "CPR Club Records" : "Top 10"}>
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
          <option value="club">CPR (alumni club)</option>
        </select>
      </PageHeader>

      {season === "club" ? (
        <ClubRecords gender={gender} />
      ) : (
        <>

      <p className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-1 rounded-sm bg-brand" aria-hidden /> this season
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-1 rounded-sm bg-fg-subtle" aria-hidden /> last season
        </span>
      </p>

      {lists === null ? (
        <p className="py-8 text-center text-sm text-fg-subtle">Loading…</p>
      ) : lists.length === 0 ? (
        <EmptyState icon={Trophy} title="The record book is empty">
          The all-time top-ten lists haven&apos;t been loaded yet.
        </EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState icon={Trophy} title="No lists for this selection">
          Try the other gender or season.
        </EmptyState>
      ) : (
        <div className="space-y-8">
          {visible.map((l) => (
            <section key={`${l.event_name}-${l.gender}-${l.season}`}>
              <h2 className="mb-1 text-2xl font-bold text-brand">{l.event_name}</h2>
              <div className="overflow-x-auto">
                <table className="data-table">
                  <caption className="sr-only">
                    {l.event_name} all-time top ten —{" "}
                    {l.gender === "m" ? "men" : "women"}, {l.season}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col" className="text-left">
                        Athlete
                      </th>
                      <th scope="col">Mark</th>
                      <th scope="col">{l.relay ? "Year" : "Date"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {l.entries
                      .slice()
                      .sort((a, b) => a.rank - b.rank)
                      .map((e, i) => {
                        const sy = entrySeasonYear(e);
                        const rowCls =
                          sy === CURRENT_SEASON_YEAR
                            ? "row-current"
                            : sy === CURRENT_SEASON_YEAR - 1
                              ? "row-prior"
                              : undefined;
                        return (
                          <tr key={i} className={rowCls}>
                            <td
                              className={
                                e.rank === 1 ? "font-semibold text-brand" : undefined
                              }
                            >
                              {e.rank}
                            </td>
                            <td className="text-left">{nameCol(l, e)}</td>
                            <td className="font-mono tabular-nums">
                              {e.link ? (
                                <a
                                  href={e.link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="!text-fg hover:!text-brand hover:underline"
                                >
                                  {e.mark}
                                </a>
                              ) : (
                                e.mark
                              )}
                            </td>
                            <td className="whitespace-nowrap text-fg-muted">
                              {l.relay ? e.year ?? "" : e.date ? fmtDateRange(e.date, e.date_end) : ""}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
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
function ClubRecords({ gender }: { gender: "m" | "f" }) {
  const mine = clubRecords.filter((r) => r.gender === gender);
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
              <h2 className="mb-1 text-2xl font-bold text-brand">{s.label}</h2>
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
                      <th scope="col" className="w-px px-2 sm:px-3">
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
                        <td className="whitespace-nowrap px-2 font-mono tabular-nums sm:px-3">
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
