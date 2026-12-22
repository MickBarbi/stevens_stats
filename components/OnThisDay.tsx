"use client";

import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { CalendarClock } from "lucide-react";
import Badge from "@/components/ui/Badge";
import XcHonorChip from "@/components/XcHonorChip";

// a Stute clipping from this date (From the Archives)
type ClipRow = { y: number; a: string; h: string };

// one row of /calendar.json (built by lib/publicData.ts)
type Row = {
  y: number;
  id: number;
  n: string;
  e: string;
  m: string;
  pb?: 0 | 1;
  sr?: 0 | 1;
  t10?: number; // all-time rank 2-10, when this mark made the top-10 list
  hon?: string; // an XC honor at the race
  meet: { name: string; slug: string } | null;
};

// an XC meet that year with no notable race: the meet and the team places
type TeamRow = { y: number; tm: string; meet: { name: string; slug: string } };

// desktop columns: ago · name · event · mark · badge · year and meet
// (the badge column widens on a day with an honor chip, so it lines up too)
const ROW_BASE = "sm:grid sm:items-baseline sm:gap-x-3";
const COLS = "sm:grid-cols-[6.5rem_minmax(0,13rem)_minmax(0,6rem)_5.5rem_2.5rem_minmax(0,1fr)]";
const COLS_HONOR = "sm:grid-cols-[6.5rem_minmax(0,13rem)_minmax(0,6rem)_5.5rem_9.5rem_minmax(0,1fr)]";
const AGO =
  "w-fit shrink-0 rounded-full bg-brand-wash px-2 py-0.5 text-xs font-semibold text-brand-ink";

const agoLabel = (n: number) =>
  n === 1 ? "1 year ago" : `${n} years ago`;

/** "On this day" — the same calendar date in Stevens history. Client-side so it
 *  reflects the real day, not the last build. Renders nothing on dates with no
 *  history (most of the off-season). */
export default function OnThisDay() {
  const [entries, setEntries] = useState<(Row | TeamRow)[] | null>(null);
  const [clip, setClip] = useState<ClipRow | null>(null);
  const [heading, setHeading] = useState("");
  const [thisYear, setThisYear] = useState(0);

  useEffect(() => {
    let live = true;
    fetch("/calendar.json")
      .then((r) => r.json())
      .then((data: Record<string, (Row | TeamRow | ClipRow)[]>) => {
        if (!live) return;
        const now = new Date();
        const key = `${String(now.getMonth() + 1).padStart(2, "0")}-${String(
          now.getDate()
        ).padStart(2, "0")}`;
        // "history" means a past year — this year's own mark belongs to the
        // Latest Results feed, not a nostalgia widget
        const day = data[key] ?? [];
        setEntries(
          day.filter((r): r is Row | TeamRow => !("a" in r) && r.y !== now.getFullYear())
        );
        setClip(day.find((r): r is ClipRow => "a" in r) ?? null);
        setThisYear(now.getFullYear());
        setHeading(
          now.toLocaleDateString(undefined, { month: "long", day: "numeric" })
        );
      })
      .catch(() => setEntries([]));
    return () => {
      live = false;
    };
  }, []);

  if (!entries || (entries.length === 0 && !clip)) return null;
  const ROW = `${ROW_BASE} ${entries.some((r) => "hon" in r && r.hon) ? COLS_HONOR : COLS}`;

  return (
    <section aria-labelledby="on-this-day" className="card overflow-hidden">
      <h2
        id="on-this-day"
        className="flex items-center gap-2 border-b border-border bg-surface px-4 py-2.5 text-sm font-bold uppercase tracking-wide text-fg"
      >
        <CalendarClock className="h-4 w-4 shrink-0 text-brand-ink" aria-hidden />
        On this day
        <span className="font-medium normal-case text-fg-subtle">
          · {heading}
        </span>
      </h2>

      {/* phone: two lines (who and the mark; then event, year, meet).
          desktop: one line, every column lined up down the list */}
      <ul className="divide-y divide-border">
        {entries.map((r, i) =>
          "tm" in r ? (
            <li key={i} className={`px-4 py-2.5 ${ROW}`}>
              <div className="flex items-baseline gap-x-2 sm:contents">
                <span className={`${AGO} sm:order-1`}>{agoLabel(thisYear - r.y)}</span>
                <Link
                  href={`/meet/${r.meet.slug}`}
                  className="min-w-0 font-medium text-fg hover:text-link sm:order-2 sm:col-span-4"
                >
                  {r.meet.name}
                </Link>
              </div>
              <div className="mt-0.5 text-xs text-fg-subtle sm:order-6 sm:mt-0 sm:truncate">
                Cross country · {r.tm}
              </div>
            </li>
          ) : (
          <li key={i} className={`px-4 py-2.5 ${ROW}`}>
            <div className="flex items-baseline gap-x-2 sm:contents">
              <span className={`${AGO} sm:order-1`}>{agoLabel(thisYear - r.y)}</span>
              <Link
                href={`/athlete/${r.id}`}
                className="min-w-0 truncate font-medium text-fg hover:text-link sm:order-2"
              >
                {r.n}
              </Link>
              <span className="ml-auto shrink-0 font-mono font-semibold tabular-nums text-fg sm:order-4 sm:ml-0 sm:text-right">
                {r.m}
              </span>
              <span className="shrink-0 sm:order-5">
                {r.hon && !r.sr && !r.t10 ? (
                  // phone: on the second line (it would push the name out)
                  <span className="hidden sm:inline">
                    <XcHonorChip honor={r.hon} />
                  </span>
                ) : r.sr ? (
                  // a filled #1 next to the #N pills; "School record" would
                  // crowd the name in this row (the tooltip says it)
                  <Badge kind="sr" label="#1" />
                ) : r.t10 ? (
                  <span
                    title={`#${r.t10} all-time`}
                    className="rounded-full border border-current px-1.5 text-2xs font-bold leading-4 text-brand-ink"
                  >
                    #{r.t10}
                  </span>
                ) : r.pb ? (
                  <Badge kind="pb" />
                ) : null}
              </span>
            </div>
            <div className="mt-0.5 text-xs text-fg-subtle sm:contents">
              {r.hon && !r.sr && !r.t10 && (
                <span className="mr-1.5 sm:hidden">
                  <XcHonorChip honor={r.hon} />
                </span>
              )}
              <span className="sm:order-3 sm:truncate sm:text-sm sm:text-fg-muted">{r.e}</span>
              <span className="sm:order-6 sm:truncate">
                <span aria-hidden className="sm:hidden"> · </span>
                {r.y}
                {r.meet && (
                  <>
                    {" · "}
                    <Link
                      href={`/meet/${r.meet.slug}`}
                      className="hover:text-brand-ink hover:underline"
                    >
                      {r.meet.name}
                    </Link>
                  </>
                )}
              </span>
            </div>
          </li>
          )
        )}
        {clip && (
          <li className={`px-4 py-2.5 ${ROW}`}>
            <div className="flex items-baseline gap-x-2 sm:contents">
              <span className={`${AGO} sm:order-1`}>{agoLabel(thisYear - clip.y)}</span>
              <Link
                href={`/history/archives/${clip.a}`}
                className="min-w-0 font-medium text-fg hover:text-link sm:order-2 sm:col-span-4"
              >
                {clip.h}
              </Link>
            </div>
            <div className="mt-0.5 text-xs text-fg-subtle sm:order-6 sm:mt-0 sm:truncate">
              In the <i>Stute</i>, {clip.y} ·{" "}
              <Link href="/history/archives" className="hover:text-brand-ink hover:underline">
                From the Archives
              </Link>
            </div>
          </li>
        )}
      </ul>
    </section>
  );
}
