"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, MapPin, ExternalLink } from "lucide-react";
import {
  countdown,
  dateRange,
  nextMeet,
  placeLabel,
  teamsLabel,
  todayIso,
  type ScheduleMeet,
} from "@/lib/schedule";
import Card from "@/components/ui/Card";

/** The meet on now or coming up. Rendered at build with the build date, then
 *  re-worked out in the browser, so it rolls to the following meet (and the
 *  countdown moves) between data refreshes. */
export default function NextMeet({
  meets,
  builtOn,
}: {
  meets: ScheduleMeet[];
  builtOn: string;
}) {
  const [today, setToday] = useState(builtOn);
  useEffect(() => setToday(todayIso()), []);

  const m = nextMeet(meets, today);
  const remaining = meets.filter((x) => x.start > today).length;
  const after = m ? meets.filter((x) => x.start > m.end).slice(0, 3) : [];

  return (
    <Card className="flex h-full flex-col p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-fg">
          <CalendarDays className="h-4 w-4 text-brand" aria-hidden />
          Next meet
        </h2>
        {m && <span className="chip">{countdown(m, today)}</span>}
      </div>

      {m ? (
        <div className="mt-3 flex-1 space-y-1.5">
          <p className="text-lg font-semibold leading-snug text-fg">{m.name}</p>
          <p className="text-sm text-fg-muted">
            {dateRange(m.start, m.end)}
            {m.time && ` · ${m.time}`}
          </p>
          {placeLabel(m) && (
            <p className="flex items-start gap-1.5 text-sm text-fg-muted">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              {placeLabel(m)}
            </p>
          )}
          <p className="text-sm text-fg-subtle">{teamsLabel(m.teams)}</p>
          {m.info && (
            <a
              href={m.info}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm text-link hover:underline"
            >
              Meet info <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          )}

          {after.length > 0 && (
            <div className="!mt-4 border-t border-border pt-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
                After that
              </h3>
              <ul className="mt-1.5 space-y-1 text-sm">
                {after.map((x) => (
                  <li key={`${x.start}-${x.name}`} className="flex items-baseline gap-3">
                    <span className="w-20 shrink-0 whitespace-nowrap text-fg-subtle sm:w-24">
                      {dateRange(x.start, x.end).replace(/^[^,]+, /, "")}
                    </span>
                    <span className="min-w-0 text-fg-muted">{x.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-3 flex-1 text-sm text-fg-muted">
          No more meets on the schedule. Next season&apos;s will show up here
          once Stevens Athletics posts it.
        </p>
      )}

      <Link href="/meet#schedule" className="mt-4 text-sm text-link hover:underline">
        {remaining > 1 ? `Full schedule · ${remaining} meets to go →` : "Full schedule →"}
      </Link>
    </Card>
  );
}
