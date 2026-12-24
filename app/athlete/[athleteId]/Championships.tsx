"use client";

import { useState } from "react";
import Link from "@/components/ui/Link";
import type { ChampFinish } from "@/lib/championships";
import { ordinal } from "@/lib/format";
import Card from "@/components/ui/Card";
import { MEDAL_FILL as MEDAL } from "@/components/ui/Place";
import RelayName from "@/components/ui/RelayName";
import { xcDistanceName } from "@/lib/xc";
import { shortHonor } from "@/components/HonorChip";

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

/** What a finish earned, beside its event: a title, an XC honor (written
 *  out on desktop, shortened on a phone), All-American, or prelims. */
function FinishTag({ f }: { f: ChampFinish }) {
  const tag = "ml-2 text-xs font-bold uppercase tracking-wide text-brand-ink";
  if (f.final && f.place === 1)
    return <span className={tag}>{f.meet.level === "national" ? "National Champion" : "Champion"}</span>;
  if (f.xc?.honor)
    return (
      <span className="block whitespace-nowrap text-xs font-bold uppercase tracking-wide text-brand-ink sm:ml-2 sm:inline-block">
        <span className="hidden sm:inline">{f.xc.honor}</span>
        <span className="sm:hidden">{shortHonor(f.xc.honor)}</span>
      </span>
    );
  if (!f.xc && f.meet.level === "national" && f.final && f.place <= 8)
    return <span className={tag}>All-American</span>;
  if (!f.final) return <span className="ml-2 text-xs uppercase tracking-wide text-fg-subtle">Prelims</span>;
  return null;
}

/** The finishes by meet, newest meet first (they come newest first). */
function byMeet(finishes: ChampFinish[]) {
  const meets: { key: string; name: string; slug: string | null; level: string; finishes: ChampFinish[] }[] = [];
  for (const f of finishes) {
    const key = f.meet_slug ?? `${f.date}|${f.meet.label}`;
    let m = meets.find((x) => x.key === key);
    if (!m) {
      // "XC" on a cross country meet, whose rows show only the distance
      const name = `${f.year} ${f.meet.label}${f.xc ? " XC" : ""}`;
      m = { key, name, slug: f.meet_slug, level: LEVEL_TAG[f.meet.level], finishes: [] };
      meets.push(m);
    }
    m.finishes.push(f);
  }
  return meets;
}

export default function Championships({ finishes }: { finishes: ChampFinish[] }) {
  const [all, setAll] = useState(false);
  if (finishes.length === 0) return null;
  const top = finishes.filter(featured);
  const shown = all || top.length === 0 ? finishes : top;
  const hidden = finishes.length - top.length;

  return (
    <section id="championships" className="scroll-mt-[calc(104px+env(safe-area-inset-top))]">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="section-title">Championships</h2>
        <p className="text-sm text-fg-muted">
          Conference, regional and national meets
        </p>
      </div>
      {/* one card per meet, its events as rows; on wide screens in two
          columns, newest down the first then the second, as on a meet page */}
      <div className="space-y-4 lg:columns-2 lg:gap-x-4 lg:space-y-0">
        {byMeet(shown).map((m) => (
          <Card key={m.key} className="overflow-hidden lg:mb-4 lg:break-inside-avoid">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-border bg-surface px-4 py-2.5">
              <h3 className="font-semibold text-fg">
                {m.slug ? (
                  <Link href={`/meet/${m.slug}`} className="hover:text-link hover:underline">
                    {m.name}
                  </Link>
                ) : (
                  m.name
                )}
              </h3>
              <span className="text-xs uppercase tracking-wide text-fg-subtle">{m.level}</span>
            </div>
            <ul className="divide-y divide-border">
              {m.finishes.map((f) => (
                <li key={f.key} className="flex items-center gap-3 px-4 py-2.5">
                  {/* a fixed slot, so a wide place ("183rd") doesn't shift the text */}
                  <span className="flex w-12 shrink-0 justify-center">
                    <PlaceMark place={f.place} final={f.final} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-fg">
                      {f.xc ? xcDistanceName(f.xc.distance) : f.event}
                      <FinishTag f={f} />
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
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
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
