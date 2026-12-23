"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Combobox,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
  Dialog,
  DialogPanel,
  DialogTitle,
} from "@headlessui/react";
import {
  ArrowRight,
  CalendarDays,
  Newspaper,
  Search,
  Trophy,
  ScrollText,
  UserRound,
} from "lucide-react";
import { stripAccents, SEARCH_EVENT } from "@/lib/search";
import { surfaceLabel, type ClubRecord } from "@/lib/clubRecords";
import { genderSlug, recordsHref, RECORDS_DEFAULT } from "@/lib/recordsPath";

// /search-index.json — built at build time by lib/publicData.ts.
type AthleteRow = { id: number; name: string; sub: string; alt?: string; alum?: 1 };
type MeetRow = { slug: string; name: string; sub: string; w?: string }; // w: extra words (an XC course)
type PostRow = { id: number; name: string; sub: string };
type ClipRow = { id: string; name: string; sub: string; w: string };
type IndexPayload = {
  athletes: AthleteRow[];
  meets: MeetRow[];
  posts: PostRow[];
  clips: ClipRow[];
  records: ClubRecord[]; // CPR club records
};

type Kind = "page" | "record" | "athlete" | "meet" | "post" | "clip";
type Common = { name: string; sub: string; href: string; _words: string[] };
type PageHit = Common & { kind: "page" };
type AthleteHit = Common & { kind: "athlete"; alum?: 1 };
type MeetHit = Common & { kind: "meet" };
type PostHit = Common & { kind: "post" };
type RecordHit = Common & { kind: "record" };
type ClipHit = Common & { kind: "clip" };
type Hit = PageHit | RecordHit | AthleteHit | MeetHit | PostHit | ClipHit;

// k: extra words a page answers to, ahead of its description's
const PAGES: { name: string; sub: string; href: string; k?: string }[] = [
  { name: "Home", sub: "Latest results feed", href: "/" },
  { name: "Roster", sub: "The full team, filterable", href: "/roster" },
  { name: "Events", sub: "Leaderboards & qualifying standards", href: "/events" },
  { name: "Progression", sub: "Team best by year, event by event", href: "/events/progression" },
  { name: "Meets", sub: "The schedule and every meet, by sport", href: "/meet" },
  { name: "Top 10", sub: "All-time top-ten boards: indoor, outdoor & cross country", href: RECORDS_DEFAULT },
  {
    name: "Cross country records",
    sub: "All-time lists by distance, and course records",
    href: recordsHref("xc", "men"),
    k: "xc 8k 6k 5k",
  },
  {
    name: "CPR club records",
    sub: "Castle Point Racing, the alumni club",
    href: recordsHref("club", "men"),
  },
  { name: "Athletes", sub: "Browse every athlete", href: "/athlete" },
  { name: "Compare", sub: "Two or three athletes head to head", href: "/compare" },
  { name: "History", sub: "Notable alumni and head coaches", href: "/history" },
  {
    name: "From the Archives",
    sub: "The Stute on Stevens XC and track, 1905–2000",
    href: "/history/archives",
  },
];

const KIND_LABEL: Record<Kind, string> = {
  page: "Pages",
  record: "Club records",
  athlete: "Athletes",
  meet: "Meets",
  post: "News",
  clip: "From the Archives",
};

const fold = (s: string) =>
  stripAccents(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// Names that mean the same thing: a text with one also answers to the
// other ("mac indoor" finds "2019 Middle Atlantic Conference Indoor ...",
// "middle atlantic" finds "2026 MAC Indoor ..."). Matched on folded text.
const ALIASES: [RegExp, string][] = [
  [/\bmac\b/, "middle atlantic conference"],
  [/\bmiddle atlantic conference\b/, "mac"],
];

/** A text's search words, folded, with any aliases added at the end. */
const words = (...parts: string[]) => {
  const text = fold(parts.join(" "));
  const extra = ALIASES.filter(([re]) => re.test(text)).map(([, also]) => also);
  return (extra.length ? `${text} ${extra.join(" ")}` : text).split(" ").filter(Boolean);
};

/** Meets: how well a meet matches, coarsely — 0 when every term starts a
 *  word, one more for each term only found inside a word, null for no
 *  match. Where in the name it matched doesn't count, so a leading year or
 *  a long name doesn't push a meet down: equal meets stay newest first. */
const meetScore = (hit: Hit, terms: string[]): number | null => {
  let total = 0;
  for (const t of terms) {
    let inside = false;
    let start = false;
    for (const w of hit._words) {
      if (w.startsWith(t)) {
        start = true;
        break;
      }
      if (!inside && w.includes(t)) inside = true;
    }
    if (start) continue;
    if (!inside) return null;
    total++;
  }
  return total;
};

// Every query term must be a prefix of some word; score rewards earlier and
// exact-word matches so "kris alv" ranks Kristopher Alvarez first.
const score = (hit: Hit, terms: string[]): number | null => {
  let total = 0;
  for (const t of terms) {
    // one pass over the words, stopping once nothing later can beat the
    // best so far (an exact word at i scores i; later words score more)
    let best = Infinity;
    const ws = hit._words;
    for (let i = 0; i < ws.length && i < best; i++) {
      const w = ws[i];
      if (w === t) best = i;
      else if (w.startsWith(t)) best = Math.min(best, i + 1);
      else if (i + 8 < best && w.includes(t)) best = i + 8;
    }
    if (best === Infinity) return null;
    total += best;
  }
  return total;
};

const PAGE_HITS: PageHit[] = PAGES.map((p) => ({
  ...p,
  kind: "page" as const,
  _words: words(p.name, p.k ?? "", p.sub),
}));

// Castle Point Racing club records — handed in by the layout (a small list,
// holders' profile names applied), so these match without waiting for the
// search index. "ruben", "marathon",
// "cpr", "castle point" and "women 4 mile" all find them.
const recordHits = (clubRecords: ClubRecord[]): RecordHit[] => clubRecords.map((r) => ({
  kind: "record" as const,
  name: `${r.event} · ${surfaceLabel(r.surface)}`,
  sub: `${r.name} · ${r.mark} · CPR ${r.gender === "f" ? "women" : "men"}`,
  href: recordsHref("club", genderSlug(r.gender)),
  _words: words(
    r.event,
    surfaceLabel(r.surface),
    r.name,
    r.gender === "f" ? "women" : "men",
    "cpr castle point racing club record"
  ),
}));

let cache: {
  athletes: AthleteHit[];
  meets: MeetHit[];
  posts: PostHit[];
  clips: ClipHit[];
  records: RecordHit[];
} | null = null;

async function loadIndex() {
  if (cache) return cache;
  const res = await fetch("/search-index.json");
  const data = (await res.json()) as IndexPayload;
  cache = {
    athletes: data.athletes.map((r) => ({
      kind: "athlete",
      name: r.name,
      sub: r.sub,
      href: `/athlete/${r.id}`,
      alum: r.alum,
      // a person's name takes no aliases (a "Mac" isn't a conference)
      _words: fold(`${r.name} ${r.alt ?? ""}`).split(" ").filter(Boolean),
    })),
    meets: data.meets.map((r) => ({
      kind: "meet",
      name: r.name,
      sub: r.sub,
      href: `/meet/${r.slug}`,
      // move a leading "2025 " year to the end so "tcnj" still matches the
      // first real word of "2025 TCNJ Invite" — the year stays searchable too
      _words: words(r.name.replace(/^(\d{4})\s+(.+)$/, "$2 $1"), r.w ?? ""),
    })),
    posts: data.posts.map((r) => ({
      kind: "post",
      name: r.name,
      sub: r.sub,
      href: `/home/${r.id}`,
      _words: words(r.name, r.sub),
    })),
    clips: (data.clips ?? []).map((r) => ({
      kind: "clip",
      name: r.name,
      sub: r.sub,
      href: `/history/archives/${r.id}`,
      _words: words(r.name, r.sub, r.w),
    })),
    records: recordHits(data.records ?? []),
  };
  return cache;
}

function Icon({ kind }: { kind: Kind }) {
  const C =
    kind === "athlete"
      ? UserRound
      : kind === "meet"
        ? CalendarDays
        : kind === "post"
          ? Newspaper
          : kind === "record"
            ? Trophy
            : kind === "clip"
              ? ScrollText
              : ArrowRight;
  return <C className="h-4 w-4" aria-hidden />;
}

export default function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<typeof cache>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // ⌘K / Ctrl-K toggles; navbar buttons fire SEARCH_EVENT.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(SEARCH_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(SEARCH_EVENT, onOpen);
    };
  }, []);

  // Fetch the index the first time the palette opens.
  useEffect(() => {
    if (open) loadIndex().then(setIndex);
  }, [open]);

  // Combobox swallows the first Escape (to close its own listbox), so the
  // Dialog needs two. Catch it in the capture phase and close in one press.
  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        setQuery("");
      }
    };
    window.addEventListener("keydown", onEsc, true);
    return () => window.removeEventListener("keydown", onEsc, true);
  }, [open]);

  const results = useMemo<Hit[]>(() => {
    const terms = fold(query).split(" ").filter(Boolean);
    if (terms.length === 0) return PAGE_HITS;
    if (!index) return [];

    // ties keep the list's own order — athletes are current-team-then-alpha,
    // meets and posts are newest-first — which beats a name-length tiebreak
    // (that buried "2025 TCNJ Invite" under a dozen shorter TCNJ meets).
    const rank = <T extends Hit>(list: readonly T[], cap: number, by = score): T[] =>
      list
        .map((h, i) => ({ h, i, s: by(h, terms) }))
        .filter((x): x is { h: T; i: number; s: number } => x.s !== null)
        .sort((a, b) => a.s - b.s || a.i - b.i)
        .slice(0, cap)
        .map((x) => x.h);

    return [
      ...rank(PAGE_HITS, 6),
      ...rank(index.athletes, 6),
      ...rank(index.records, 4),
      ...rank(index.meets, 6, meetScore),
      ...rank(index.posts, 4),
      ...rank(index.clips, 4),
    ];
  }, [query, index]);

  const loading = !index && fold(query).length > 0;

  const go = (hit: Hit | null) => {
    if (!hit) return;
    setOpen(false);
    setQuery("");
    router.push(hit.href);
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        setOpen(false);
        setQuery("");
      }}
      initialFocus={inputRef}
      className="relative z-80"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
        aria-hidden="true"
      />
      <div
        className="fixed inset-0 flex items-start justify-center p-4 pt-[12vh]"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setOpen(false);
            setQuery("");
          }
        }}
      >
        <DialogPanel className="card w-full max-w-lg overflow-hidden">
          <DialogTitle className="sr-only">Search Stevens Stats</DialogTitle>
          <Combobox<Hit> onChange={go} immediate>
            <div className="flex items-center gap-2 border-b border-border px-3.5">
              <Search className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
              <ComboboxInput
                ref={inputRef}
                aria-label="Search athletes, meets and pages"
                autoComplete="off"
                spellCheck={false}
                className="w-full bg-transparent py-3.5 text-sm text-fg placeholder:text-fg-subtle focus:outline-hidden"
                placeholder="Search athletes, meets, pages…"
                onChange={(e) => setQuery(e.target.value)}
                displayValue={() => ""}
              />
              <kbd className="hidden shrink-0 rounded-sm border border-border px-1.5 py-0.5 text-2xs font-medium text-fg-subtle sm:block">
                Esc
              </kbd>
            </div>

            <ComboboxOptions static className="max-h-88 overflow-y-auto p-1.5">
              {results.length === 0 ? (
                <p className="px-3 py-8 text-center text-sm text-fg-subtle">
                  {loading ? "Searching…" : `No matches for “${query}”`}
                </p>
              ) : (
                results.map((hit, i) => {
                  const showHeader =
                    fold(query).length > 0 &&
                    (i === 0 || results[i - 1].kind !== hit.kind);
                  return (
                    <Fragment key={`${hit.kind}:${hit.href}:${hit.name}:${hit.sub}`}>
                      {showHeader && (
                        <div className="px-3 pb-1 pt-3 text-2xs font-semibold uppercase tracking-wide text-fg-subtle first:pt-1">
                          {KIND_LABEL[hit.kind]}
                        </div>
                      )}
                      <ComboboxOption
                        value={hit}
                        className="group flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm data-focus:bg-surface"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-brand-wash text-brand-ink">
                          <Icon kind={hit.kind} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate font-medium text-fg">
                              {hit.name}
                            </span>
                            {hit.kind === "athlete" && hit.alum && (
                              <span className="shrink-0 rounded-full border border-border px-1.5 text-2xs font-semibold uppercase leading-4 text-fg-subtle">
                                alum
                              </span>
                            )}
                          </span>
                          <span className="block truncate text-xs text-fg-subtle">
                            {hit.sub}
                          </span>
                        </span>
                      </ComboboxOption>
                    </Fragment>
                  );
                })
              )}
            </ComboboxOptions>
          </Combobox>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
