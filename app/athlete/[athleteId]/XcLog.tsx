"use client";

// The cross country seasons of an athlete's results log: a season per fall,
// a card per meet, a row per race, laid out like the track seasons
// (ResultsLog.tsx) and closed until clicked.

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import Link from "@/components/ui/Link";
import Place from "@/components/ui/Place";
import Badge from "@/components/ui/Badge";
import XcHonorChip from "@/components/XcHonorChip";
import { useHonors } from "./honorContext";
import type { XcLogRow, XcLogSeason } from "@/lib/data";
import { formatXcTime, xcDistanceName, xcGap, xcMeetUrl, xcMilePace } from "@/lib/xc";

const dateLabel = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

/** A gap between two times: "21.5", or "1:02.3" past a minute. */

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

function Row({ r }: { r: XcLogRow }) {
  const pace = xcMilePace(r.mark, r.distance);
  const honor = useHonors().xc.get(r.meet_id);
  return (
    <li className={`log-row ${r.pb === "current" ? "feed-pb" : ""}`}>
      <span className="log-event">{xcDistanceName(r.distance)}</span>
      <span className="log-mark">
        <a href={xcMeetUrl(r.meet_id)} target="_blank" rel="noopener noreferrer" className="link-mark">
          {formatXcTime(r.mark)}
        </a>
      </span>
      <Place place={r.place} />
      <span className="log-extras">
        {honor && <XcHonorChip honor={honor} />}
        {r.pb && (
          <Badge
            kind="pb"
            past={r.pb === "past"}
            title={
              (r.pb === "current"
                ? "Personal best: still their best at this distance"
                : "Personal best at the time; since improved") +
              (r.pb_delta == null ? " (first race at this distance)" : "")
            }
          />
        )}
        {r.pb && r.pb_delta != null && (
          <span className={`text-xs font-medium ${r.pb === "past" ? "text-fg-subtle" : "text-pb"}`}>
            −{xcGap(r.pb_delta)}
          </span>
        )}
        {r.sb && (
          <Badge
            kind="sb"
            past={r.sb === "past"}
            title={
              r.sb === "current"
                ? "Season best: their best time of the season at this distance"
                : "Season best at the time; improved later that season"
            }
          />
        )}
        {pace && <span className="text-xs text-fg-subtle">{pace}/mi</span>}
        {r.course && <span className="text-xs text-fg-subtle">{r.course}</span>}
      </span>
      {r.off_pb != null && <span className="log-off">{xcGap(r.off_pb)} off PB</span>}
    </li>
  );
}

function Meet({ rows }: { rows: XcLogRow[] }) {
  const m = rows[0];
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-bg">
      <div className="flex flex-wrap items-baseline gap-x-2 border-b border-border bg-brand-wash px-4 py-2 text-sm">
        <span className="whitespace-nowrap text-fg-subtle">{dateLabel(m.date)}</span>
        {m.meet_slug ? (
          <Link href={`/meet/${m.meet_slug}`} className="font-medium text-fg hover:text-link hover:underline">
            {m.meet_name}
          </Link>
        ) : (
          <span className="font-medium text-fg">{m.meet_name}</span>
        )}
        {m.champ && (
          <span className="rounded-sm bg-brand px-1.5 py-px text-2xs leading-5 font-semibold uppercase tracking-wide text-brand-fg">
            {m.champ} Championship
          </span>
        )}
      </div>
      <ul className="divide-y divide-border">
        {rows.map((r) => (
          <Row key={r.result_id} r={r} />
        ))}
      </ul>
    </div>
  );
}

/** The rows of a season, one group per meet (newest first). */
const byMeet = (rows: XcLogRow[]): XcLogRow[][] => {
  const groups = new Map<number, XcLogRow[]>();
  for (const r of rows) groups.set(r.meet_id, [...(groups.get(r.meet_id) ?? []), r]);
  return [...groups.values()];
};

export const xcMeetCount = (s: XcLogSeason) => new Set(s.rows.map((r) => r.meet_id)).size;

export default function XcSeason({ s, open }: { s: XcLogSeason; open: boolean }) {
  // drawn on first open, like a closed track season
  const [drawn, setDrawn] = useState(open);
  const summary = [plural(xcMeetCount(s), "meet"), s.pb_count > 0 && plural(s.pb_count, "PB")].filter(Boolean);
  return (
    <details
      open={open}
      onToggle={(e) => {
        if (e.currentTarget.open) setDrawn(true);
      }}
      className="group overflow-hidden rounded-card border border-border bg-bg"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 hover:bg-surface [&::-webkit-details-marker]:hidden">
        <span>
          <span className="font-semibold text-fg">{s.label}</span>
          <span className="block text-sm text-fg-subtle sm:ml-2 sm:inline">{summary.join(" · ")}</span>
        </span>
        <ChevronDown
          className="h-4 w-4 shrink-0 text-fg-muted transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      {drawn && (
        <div className="space-y-2 border-t border-border bg-surface p-2 md:grid md:grid-cols-2 md:items-start md:gap-3 md:space-y-0 md:p-3">
          {byMeet(s.rows).map((rows) => (
            <Meet key={rows[0].meet_id} rows={rows} />
          ))}
        </div>
      )}
    </details>
  );
}
