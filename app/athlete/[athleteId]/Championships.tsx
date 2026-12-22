"use client";

import { useState } from "react";
import Link from "@/components/ui/Link";
import type { ChampFinish } from "@/lib/championships";
import { ordinal } from "@/lib/format";
import Card from "@/components/ui/Card";
import { MEDAL_FILL as MEDAL } from "@/components/ui/Place";
import RelayName from "@/components/ui/RelayName";
import { xcDistanceName } from "@/lib/xc";
import { shortHonor } from "@/components/XcHonorChip";

const PlaceMark = ({ place, final = true }: { place: number; final?: boolean }) => (
  <span
    title={final ? `${ordinal(place)} place` : `${ordinal(place)} in the prelims`}
    className={`inline-flex h-9 min-w-9 shrink-0 items-center px-1 justify-center rounded-full border text-sm font-bold tabular-nums ${
      final && MEDAL[place] ? MEDAL[place] : "border-border bg-surface text-fg-muted"
    }`}
  >
    {ordinal(place)}
  </span>
);

// What counts as worth showing up front: a podium anywhere, a scoring place
// (top 8) in a final, every NCAA appearance, and a cross country race that
// earned an honor (All-Conference, All-Region). The rest open on request.
const featured = (f: ChampFinish) =>
  f.meet.level === "national" || (f.final && f.place <= 8) || !!f.xc?.honor;

const LEVEL_TAG: Record<ChampFinish["meet"]["level"], string> = {
  national: "National",
  region: "Regional",
  conference: "Conference",
};

export default function Championships({ finishes }: { finishes: ChampFinish[] }) {
  const [all, setAll] = useState(false);
  if (finishes.length === 0) return null;
  const top = finishes.filter(featured);
  const shown = all || top.length === 0 ? finishes : top;
  const hidden = finishes.length - top.length;

  return (
    <section id="championships" className="scroll-mt-20">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="section-title">Championships</h2>
        <p className="text-sm text-fg-muted">
          Conference, regional and national meets
        </p>
      </div>
      <Card className="divide-y divide-border">
        {shown.map((f) => (
          <div key={f.key} className="flex items-center gap-3 px-4 py-3">
            {/* a fixed slot, so a wide place ("183rd") doesn't shift the text */}
            <span className="flex w-12 shrink-0 justify-center">
              <PlaceMark place={f.place} final={f.final} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-fg">
                {f.event}
                {f.final && f.place === 1 && (
                  <span className="ml-2 text-xs font-bold uppercase tracking-wide text-brand-ink">
                    {f.meet.level === "national" ? "National Champion" : "Champion"}
                  </span>
                )}
                {f.xc?.honor && f.place > 1 && (
                  // written out on desktop, shortened on a phone
                  <span className="block whitespace-nowrap text-xs font-bold uppercase tracking-wide text-brand-ink sm:ml-2 sm:inline-block">
                    <span className="hidden sm:inline">{f.xc.honor}</span>
                    <span className="sm:hidden">{shortHonor(f.xc.honor)}</span>
                  </span>
                )}
                {!f.xc && f.meet.level === "national" && f.final && f.place > 1 && f.place <= 8 && (
                  <span className="ml-2 text-xs font-bold uppercase tracking-wide text-brand-ink">
                    All-American
                  </span>
                )}
                {!f.final && (
                  <span className="ml-2 text-xs uppercase tracking-wide text-fg-subtle">
                    Prelims
                  </span>
                )}
              </p>
              <p className="truncate text-sm text-fg-muted">
                {f.meet_slug ? (
                  <Link href={`/meet/${f.meet_slug}`} className="hover:text-link hover:underline">
                    {f.year} {f.meet.label}
                  </Link>
                ) : (
                  `${f.year} ${f.meet.label}`
                )}
                {f.xc && ` · ${xcDistanceName(f.xc.distance)}`}
                <span className="hidden text-fg-subtle sm:inline"> · {LEVEL_TAG[f.meet.level]}</span>
              </p>
              {f.teammates.length > 0 && (
                <p className="truncate text-xs text-fg-subtle">
                  with{" "}
                  {f.teammates.map((t, i) => (
                    <span key={i}>
                      {i > 0 && ", "}
                      <RelayName name={t} />
                    </span>
                  ))}
                </p>
              )}
            </div>
            {f.link ? (
              <a
                href={f.link}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 font-mono tabular-nums text-fg hover:text-link"
              >
                {f.mark}
              </a>
            ) : (
              <span className="shrink-0 font-mono tabular-nums text-fg">{f.mark}</span>
            )}
          </div>
        ))}
      </Card>
      {hidden > 0 && top.length > 0 && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="mt-3 text-sm text-link hover:underline"
        >
          {all ? "Show the top finishes only" : `Show all ${finishes.length} championship results`}
        </button>
      )}
    </section>
  );
}
