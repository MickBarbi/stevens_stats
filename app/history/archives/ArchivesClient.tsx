"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "@/components/ui/Link";
import { Search } from "lucide-react";
import RandomClipping from "./RandomClipping";
import { useClientValue } from "@/lib/useClientValue";

export type ArchiveItem = {
  id: string;
  date: string; // "Feb 18, 2000"
  year: number;
  headline: string;
  headline_added: boolean;
  summary: string;
  sport: string;
  kind: string | null; // "Record", "Championship", ...
  highlight: boolean;
  names: string[];
  meet: string | null; // the meet or event it covers
  refs: string[]; // where its linked names go (?who= filters by one)
};

const SPORTS = [
  { id: "all", label: "All" },
  { id: "cross_country", label: "Cross country" },
  { id: "track_field", label: "Track & field" },
];

const decadeOf = (y: number) => Math.floor(y / 10) * 10;
const fold = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const chipCls =
  "chip shrink-0 whitespace-nowrap transition-colors hover:text-fg aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-brand-fg";

/** The clipping timeline: decade, sport and highlights filters plus a search
 *  over headlines, summaries and names (?q= presets it, e.g. from a History
 *  card's "In the Stute" link). */
export default function ArchivesClient({ items }: { items: ArchiveItem[] }) {
  const [decade, setDecade] = useState<number | null>(null);
  const [sport, setSport] = useState("all");
  const [highlights, setHighlights] = useState(false);
  // ?q= presets the search box (until the reader types)
  const presetQ = useClientValue(
    () => new URLSearchParams(window.location.search).get("q") ?? "",
    "",
  );
  const [typed, setQ] = useState<string | null>(null);
  const q = typed ?? presetQ;
  // ?who=<history card or profile path>&name=<label>: only clippings naming
  // that person (from a History card's "In the Stute" link). Read as one
  // string so the snapshot is stable; ✕ drops it.
  const whoParam = useClientValue(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("who");
    return ref ? `${ref}\n${params.get("name") ?? "one person"}` : "";
  }, "");
  const [whoCleared, setWhoCleared] = useState(false);
  const who = useMemo(() => {
    if (whoCleared || !whoParam) return null;
    const [ref, name] = whoParam.split("\n");
    return { ref, name };
  }, [whoParam, whoCleared]);

  // keep ?q= in step with the box, so a search can be shared or bookmarked
  // (once they've typed: until then the URL already holds the preset)
  useEffect(() => {
    if (typed === null) return;
    const params = new URLSearchParams(window.location.search);
    if (q) params.set("q", q);
    else params.delete("q");
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [q, typed]);

  const decades = useMemo(
    () => [...new Set(items.map((i) => decadeOf(i.year)))].sort((a, b) => a - b),
    [items]
  );

  const shown = useMemo(() => {
    const words = fold(q).split(/\s+/).filter(Boolean);
    return items.filter(
      (i) =>
        (decade == null || decadeOf(i.year) === decade) &&
        (sport === "all" || i.sport === sport || i.sport === "both") &&
        (!highlights || i.highlight) &&
        (!who || i.refs.includes(who.ref)) &&
        words.every((w) =>
          fold(`${i.headline} ${i.summary} ${i.names.join(" ")} ${i.meet ?? ""} ${i.date}`).includes(w)
        )
    );
  }, [items, decade, sport, highlights, q, who]);

  const groups: { decade: number; items: ArchiveItem[] }[] = [];
  for (const i of shown) {
    const d = decadeOf(i.year);
    const last = groups.at(-1);
    if (last?.decade === d) last.items.push(i);
    else groups.push({ decade: d, items: [i] });
  }

  return (
    <div>
      <div className="mb-6 space-y-3">
        <div className="flex max-w-xl gap-2">
        <label className="relative block flex-1">
          <span className="sr-only">Search the archives</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search names, meets, years"
            className="w-full rounded-lg border border-border bg-surface-raised py-2 pl-9 pr-3 text-sm text-fg placeholder:text-fg-subtle focus:border-link focus:outline-hidden"
          />
        </label>
        <RandomClipping ids={shown.map((i) => i.id)} className="shrink-0" />
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Decade">
          <button type="button" aria-pressed={decade == null} onClick={() => setDecade(null)} className={chipCls}>
            Every decade
          </button>
          {decades.map((d) => (
            <button key={d} type="button" aria-pressed={decade === d} onClick={() => setDecade(d)} className={chipCls}>
              {d}s
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Sport">
          {SPORTS.map((s) => (
            <button key={s.id} type="button" aria-pressed={sport === s.id} onClick={() => setSport(s.id)} className={chipCls}>
              {s.label}
            </button>
          ))}
          <button type="button" aria-pressed={highlights} onClick={() => setHighlights(!highlights)} className={chipCls}>
            Records &amp; championships
          </button>
          {who && (
            <button
              type="button"
              onClick={() => {
                setWhoCleared(true);
                const params = new URLSearchParams(window.location.search);
                params.delete("who");
                params.delete("name");
                const qs = params.toString();
                window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
              }}
              className={chipCls}
              aria-pressed
              title="Show every clipping"
            >
              Naming {who.name} ✕
            </button>
          )}
          <span className="text-sm text-fg-subtle">
            {shown.length} {shown.length === 1 ? "clipping" : "clippings"}
          </span>
        </div>
      </div>

      {groups.length === 0 ? (
        <p className="text-sm text-fg-muted">No clippings match.</p>
      ) : (
        <div className="space-y-8">
          {groups.map((g) => (
            <section key={g.decade}>
              <h2 className="section-title mb-3">{g.decade}s</h2>
              <ol className="relative space-y-3 border-l-2 border-brand-wash pl-4 sm:pl-6">
                {g.items.map((i) => (
                  <li key={i.id} className="relative">
                    <span aria-hidden className={`absolute left-[-23px] top-4 h-2.5 w-2.5 rounded-full sm:left-[-31px] ${i.highlight ? "bg-brand" : "bg-border"}`} />
                    <Link
                      href={`/history/archives/${i.id}`}
                      className="block rounded-card border border-border bg-surface-raised p-4 transition-colors hover:border-link"
                    >
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-fg-subtle">
                        <span>{i.date}</span>
                        {i.sport === "cross_country" && <span>· Cross country</span>}
                        {i.sport === "track_field" && <span>· Track &amp; field</span>}
                        {i.kind && (
                          <span className="rounded-full border border-current px-1.5 py-px text-2xs font-bold uppercase leading-none tracking-wide text-brand-ink">
                            {i.kind}
                          </span>
                        )}
                      </div>
                      <h3 className={`mt-1 font-semibold leading-snug text-fg ${i.headline_added ? "italic" : ""}`}>
                        {i.headline}
                      </h3>
                      <p className="mt-1 text-sm text-fg-muted">{i.summary}</p>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
