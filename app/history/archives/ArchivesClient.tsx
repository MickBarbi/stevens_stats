"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "@/components/ui/Link";
import { Search } from "lucide-react";
import RandomClipping from "./RandomClipping";
import { useClientValue } from "@/lib/useClientValue";
import type { ArchiveDecade, ArchiveItem } from "@/lib/archives";
import { stripAccents } from "@/lib/search";

const SPORTS = [
  { id: "all", label: "All" },
  { id: "cross_country", label: "Cross country" },
  { id: "track_field", label: "Track & field" },
];

const decadeOf = (y: number) => Math.floor(y / 10) * 10;
const decadeHref = (d: number) => `/history/archives/decades/${d}s`;
const fold = (s: string) => stripAccents(s.toLowerCase());

const chipCls =
  "chip shrink-0 whitespace-nowrap transition-colors hover:text-fg aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-brand-fg aria-[current=page]:border-brand aria-[current=page]:bg-brand aria-[current=page]:text-brand-fg";

// Every clipping (/archives-index.json, a static file), fetched once, the
// first time the front page needs it: a search, a filter, or a ?q= / ?who=
// link. Until then the front page carries only the decade cards.
let indexPromise: Promise<ArchiveItem[]> | null = null;
const loadIndex = () =>
  (indexPromise ??= fetch("/archives-index.json")
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .catch((e) => {
      indexPromise = null; // let a later search retry
      throw e;
    }));

/** The clipping archive. On the front page (no `items`): the search, filters
 *  and a card per decade; searching or filtering loads every clipping and
 *  lists the matches. On a decade's page (`items` and `decade`): that
 *  decade's timeline, with the same search and filters over it. ?q= presets
 *  the search and ?who= narrows to one person (a History card's "In the
 *  Stute" link). */
export default function ArchivesClient({
  decades,
  decade,
  items: decadeItems,
}: {
  decades: ArchiveDecade[];
  decade?: number;
  items?: ArchiveItem[];
}) {
  const front = decadeItems == null;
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

  const filtering = q.trim() !== "" || who != null || sport !== "all" || highlights;

  // the front page's list of every clipping, once it's needed
  const [index, setIndex] = useState<ArchiveItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => {
    if (!front || index) return;
    loadIndex().then(
      (list) => {
        setIndex(list);
        setFailed(false);
      },
      () => setFailed(true)
    );
  };
  // load() only sets state once the fetch settles (never synchronously)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (filtering) load(); }, [filtering]);

  const items = decadeItems ?? index;
  const shown = useMemo(() => {
    if (!items) return [];
    const words = fold(q).split(/\s+/).filter(Boolean);
    return items.filter(
      (i) =>
        (sport === "all" || i.sport === sport || i.sport === "both") &&
        (!highlights || i.highlight) &&
        (!who || i.refs.includes(who.ref)) &&
        words.every((w) =>
          fold(`${i.headline} ${i.summary} ${i.names.join(" ")} ${i.meet ?? ""} ${i.date}`).includes(w)
        )
    );
  }, [items, sport, highlights, q, who]);

  // the front page lists clippings only while searching or filtering
  const listing = !front || filtering;

  // under a decade heading on the front page; straight under the page's title
  // on a decade's own page
  const Title = front ? "h3" : "h2";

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
            <span className="sr-only">
              {front ? "Search the archives" : `Search the ${decade}s`}
            </span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onFocus={load}
              onPointerEnter={load}
              placeholder={front ? "Name, meet or year" : `Search the ${decade}s`}
              aria-label={front ? "Search the clippings by name, meet or year" : `Search the ${decade}s clippings`}
              className="w-full rounded-md border border-border bg-surface-raised py-2 pl-9 pr-3 text-sm text-fg placeholder:text-fg-subtle focus:border-link focus:outline-hidden"
            />
          </label>
          {/* the front page, before a search: any clipping (RandomClipping
              reads the ids from the search index itself) */}
          <RandomClipping
            ids={listing && items ? shown.map((i) => i.id) : undefined}
            className="shrink-0"
          />
        </div>
        {!front && (
          <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="Decade">
            <Link href="/history/archives" className={chipCls}>
              Every decade
            </Link>
            {decades.map((d) => (
              <Link
                key={d.decade}
                href={decadeHref(d.decade)}
                aria-current={d.decade === decade ? "page" : undefined}
                className={chipCls}
              >
                {d.decade}s
              </Link>
            ))}
          </nav>
        )}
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
          {listing && items && (
            <span className="text-sm text-fg-subtle">
              {shown.length} {shown.length === 1 ? "clipping" : "clippings"}
            </span>
          )}
        </div>
      </div>

      {!listing ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {decades.map((d) => (
            <li key={d.decade}>
              <Link
                href={decadeHref(d.decade)}
                className="block h-full rounded-card border border-border bg-surface-raised p-4 transition-colors hover:border-link"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="section-title text-brand-ink">{d.decade}s</h2>
                  <span className="text-xs text-fg-subtle">
                    {d.count} {d.count === 1 ? "clipping" : "clippings"}
                  </span>
                </div>
                {d.caption && <p className="mt-1.5 text-sm text-fg-muted">{d.caption}</p>}
              </Link>
            </li>
          ))}
        </ul>
      ) : !items ? (
        <p className="text-sm text-fg-muted" role="status">
          {failed ? "Couldn't load the clippings. Try again in a moment." : "Loading clippings…"}
        </p>
      ) : groups.length === 0 ? (
        <p className="text-sm text-fg-muted">No clippings match.</p>
      ) : (
        <div className="space-y-8">
          {groups.map((g) => (
            <section key={g.decade}>
              {/* a decade's own page is titled with it already */}
              {front && <h2 className="section-title mb-3">{g.decade}s</h2>}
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
                      <Title className={`mt-1 font-semibold leading-snug text-fg ${i.headline_added ? "italic" : ""}`}>
                        {i.headline}
                      </Title>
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
