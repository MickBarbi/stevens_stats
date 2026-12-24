"use client";

// The cross country records board (/records/xc/<gender>): an all-time list
// per distance (XC_LIST_DISTANCES in lib/xc.ts: each runner's best on any
// course), then course records (Stevens' fastest on each course). Built on
// the server (page.tsx) and passed in whole.

import { useState } from "react";
import Link from "@/components/ui/Link";
import { formatXcTime, xcDistanceName, xcMeetUrl } from "@/lib/xc";

/** One runner on a list: their best, where and when. */
export type XcBoardEntry = {
  rank: number;
  athlete_id: number;
  name: string;
  mark: number;
  meet_id: number;
  date: string;
  year: number; // competitive year (fall 2025 -> 2026), for the season accents
  course: string | null;
};

export type XcBoard = {
  lists: { distance: string; entries: XcBoardEntry[] }[];
  courses: { course: string; distance: string; runners: number; entries: XcBoardEntry[] }[];
};

const LIST_SHOWN = 10;
const COURSES_SHOWN = 12;
const COURSE_TOP = 5; // page.tsx sends this many per course

const fmtDate = (iso: string, month: "long" | "short") =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", { month, day: "numeric", year: "numeric" });

/** "Nov '16" */
const shortDate = (iso: string) =>
  `${new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", { month: "short" })} '${iso.slice(2, 4)}`;

// Phones get "Nov '16" so the names keep room.
const EntryDate = ({ iso }: { iso: string }) => (
  <>
    <span className="sm:hidden">{shortDate(iso)}</span>
    <span className="hidden sm:inline">{fmtDate(iso, "long")}</span>
  </>
);

const nameLink = (e: XcBoardEntry) => (
  <Link href={`/athlete/${e.athlete_id}`} className="link-name text-fg">
    {e.name}
  </Link>
);

const rowClass = (e: XcBoardEntry, currentYear: number) =>
  e.year === currentYear ? "row-current" : e.year === currentYear - 1 ? "row-prior" : undefined;

/** "Lehigh University, Bethlehem, PA" -> ["Lehigh University", "Bethlehem, PA"] */
const splitCourse = (c: string): [string, string] => {
  const i = c.indexOf(",");
  return i < 0 ? [c, ""] : [c.slice(0, i), c.slice(i + 1).trim()];
};

function DistanceList({
  distance,
  entries,
  sex,
  currentYear,
}: {
  distance: string;
  entries: XcBoardEntry[];
  sex: "m" | "f";
  currentYear: number;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? entries : entries.filter((e) => e.rank <= LIST_SHOWN);
  const name = xcDistanceName(distance);
  return (
    <section className="min-w-0">
      <h2 className="mb-1 text-2xl font-bold text-brand-ink">{name}</h2>
      <div className="overflow-x-auto">
        <table className="data-table">
          <caption className="sr-only">
            {name} cross country all-time list — {sex === "m" ? "men" : "women"}
          </caption>
          <thead>
            <tr>
              <th scope="col" className="w-px text-center">
                #
              </th>
              <th scope="col">Athlete</th>
              <th scope="col" className="text-center sm:w-28">
                Time
              </th>
              <th scope="col" className="sm:w-44">
                Date
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((e) => (
              <tr key={e.athlete_id} className={rowClass(e, currentYear)}>
                <td className={`text-center ${e.rank === 1 ? "font-semibold text-brand-ink" : ""}`}>{e.rank}</td>
                <td>
                  {nameLink(e)}
                  {e.course && (
                    // one line on a phone, cut off with "…" (the whole name on hover)
                    <span
                      className="block max-w-[8rem] truncate font-sans text-xs text-fg-muted sm:max-w-none sm:whitespace-normal"
                      title={e.course}
                    >
                      {splitCourse(e.course)[0]}
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap text-center font-mono tabular-nums">
                  <a
                    href={xcMeetUrl(e.meet_id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-fg hover:text-brand-ink hover:underline"
                  >
                    {formatXcTime(e.mark)}
                  </a>
                </td>
                <td className="whitespace-nowrap text-fg-muted">
                  <EntryDate iso={e.date} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {entries.length > shown.length || all ? (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 text-sm text-link hover:underline">
          {all ? "Show the top 10" : `Show all ${entries.length} runners`}
        </button>
      ) : null}
    </section>
  );
}

function CourseCard({
  c,
  currentYear,
}: {
  c: XcBoard["courses"][number];
  currentYear: number;
}) {
  const [place, where] = splitCourse(c.course);
  return (
    <section className="min-w-0 rounded-card border border-border bg-surface-raised">
      <div className="flex items-baseline justify-between gap-3 border-b border-border px-4 py-2.5">
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-fg" title={c.course}>
            {place}
          </h3>
          {where && <p className="truncate text-xs text-fg-subtle">{where}</p>}
        </div>
        <span className="shrink-0 text-sm font-semibold text-brand-ink">{xcDistanceName(c.distance)}</span>
      </div>
      <ol className="board-list divide-y divide-border text-sm">
        {c.entries.map((e) => (
          <li
            key={e.athlete_id}
            className={`flex items-baseline gap-3 px-4 py-1.5 ${rowClass(e, currentYear) ?? ""}`}
          >
            <span className={`w-5 shrink-0 text-center tabular-nums ${e.rank === 1 ? "font-semibold text-brand-ink" : "text-fg-subtle"}`}>
              {e.rank}
            </span>
            <span className="min-w-0 flex-1 truncate">{nameLink(e)}</span>
            <a
              href={xcMeetUrl(e.meet_id)}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 font-mono tabular-nums text-fg hover:text-brand-ink hover:underline"
            >
              {formatXcTime(e.mark)}
            </a>
            <span className="w-10 shrink-0 text-right text-xs tabular-nums text-fg-muted">{e.date.slice(0, 4)}</span>
          </li>
        ))}
      </ol>
      {c.runners > c.entries.length && (
        <p className="border-t border-border px-4 py-1.5 text-xs text-fg-subtle">
          {c.runners} Stevens runners have raced it
        </p>
      )}
    </section>
  );
}

export default function XcRecords({
  board,
  sex,
  currentYear,
}: {
  board: XcBoard;
  sex: "m" | "f";
  currentYear: number;
}) {
  const [allCourses, setAllCourses] = useState(false);
  const courses = allCourses ? board.courses : board.courses.slice(0, COURSES_SHOWN);
  return (
    <>
      <p className="mb-5 max-w-2xl text-sm text-fg-muted">
        Each runner&apos;s best at the distance, on any course. Courses differ (hills, footing,
        weather), so a list ranks times rather than races; the course records below compare like
        with like.
      </p>
      <p className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-1 rounded-xs bg-brand" aria-hidden /> this season
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-1 rounded-xs bg-fg-subtle" aria-hidden /> last season
        </span>
      </p>
      <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-2">
        {board.lists.map((l) => (
          <DistanceList key={l.distance} distance={l.distance} entries={l.entries} sex={sex} currentYear={currentYear} />
        ))}
      </div>

      <section className="mt-12">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="text-2xl font-bold text-brand-ink">Course records</h2>
          <p className="text-sm text-fg-muted">
            Stevens&apos; fastest on each course, most-raced first · top {COURSE_TOP}
          </p>
        </div>
        <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <CourseCard key={`${c.course}|${c.distance}`} c={c} currentYear={currentYear} />
          ))}
        </div>
        {board.courses.length > COURSES_SHOWN && (
          <button
            type="button"
            onClick={() => setAllCourses((v) => !v)}
            className="mt-3 text-sm text-link hover:underline"
          >
            {allCourses ? "Show fewer courses" : `Show all ${board.courses.length} courses`}
          </button>
        )}
      </section>
    </>
  );
}

