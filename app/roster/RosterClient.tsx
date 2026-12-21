"use client";

import { useMemo, useState } from "react";
import Link from "@/components/ui/Link";
import { SearchX } from "lucide-react";
import { alumniLabel, isFormerAthlete } from "@/lib/athlete";
import type { RosterEntry } from "@/lib/data";
import { formatMark, markKind } from "@/lib/format";
import { formatXcTime, isXcEventId } from "@/lib/xc";
import Card from "@/components/ui/Card";
import PageHeader from "@/components/ui/PageHeader";
import AthletePhoto from "@/components/ui/AthletePhoto";
import EmptyState from "@/components/ui/EmptyState";

type EventOpt = { event_id: number; event_name: string; higher_is_better: boolean };
type Scope = "current" | "alumni" | "all";

const YEAR_LABEL: Record<number, string> = {
  1: "First-Year",
  2: "Sophomore",
  3: "Junior",
  4: "Senior",
  5: "Grad Student",
  6: "Grad Student",
};

// Everyone, alumni included (/roster-all.json, a static file), fetched once,
// the first time someone picks Alumni or Everyone (or points at the menu).
// The page itself carries only the current team.
let allPromise: Promise<RosterEntry[]> | null = null;
const loadAll = () =>
  (allPromise ??= fetch("/roster-all.json")
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .catch((e) => {
      allPromise = null; // let a later pick retry
      throw e;
    }));

const RosterClient = ({
  current,
  events,
}: {
  current: RosterEntry[];
  events: EventOpt[];
}) => {
  const [scope, setScope] = useState<Scope>("current");
  const [everyone, setEveryone] = useState<RosterEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => {
    if (everyone) return;
    loadAll().then(
      (list) => {
        setEveryone(list);
        setFailed(false);
      },
      () => setFailed(true)
    );
  };
  // the current team needs nothing more; alumni wait for the full list
  const entries = scope === "current" ? current : everyone;
  const waiting = entries == null;
  const [eventId, setEventId] = useState("");
  const [year, setYear] = useState("");
  const [sex, setSex] = useState("");

  const inScope = (e: RosterEntry) => {
    const former = isFormerAthlete(e.athlete);
    return scope === "all" ? true : scope === "alumni" ? former : !former;
  };

  // events someone in the current scope has actually competed in
  const eventOpts = useMemo(() => {
    const ids = new Set<number>();
    for (const e of entries ?? []) if (inScope(e)) for (const id in e.marks) ids.add(Number(id));
    return events.filter((e) => ids.has(e.event_id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, events, scope]);

  const eventName = useMemo(() => new Map(events.map((e) => [e.event_id, e.event_name])), [events]);

  const selectedEvent = eventId
    ? events.find((e) => e.event_id === Number(eventId)) ?? null
    : null;

  const visible = useMemo(() => {
    const list = (entries ?? []).filter((e) => {
      if (!inScope(e)) return false;
      const a = e.athlete;
      if (sex !== "" && a.sex !== sex) return false;
      if (scope === "current" && year !== "") {
        const y = String(a.year);
        if (y !== year && !(y === "6" && year === "5")) return false;
      }
      if (
        selectedEvent &&
        e.marks[selectedEvent.event_id] == null
      )
        return false;
      return true;
    });

    if (selectedEvent) {
      const markOf = (e: RosterEntry) => e.marks[selectedEvent.event_id];
      list.sort((a, b) =>
        selectedEvent.higher_is_better ? markOf(b) - markOf(a) : markOf(a) - markOf(b)
      );
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, scope, sex, year, selectedEvent]);

  const countLabel = (n: number) =>
    scope === "alumni"
      ? `${n} alumni`
      : `${n} ${scope === "current" ? "current " : ""}athlete${n === 1 ? "" : "s"}`;

  return (
    <div>
      <PageHeader title="Roster">
        <select
          aria-label="Which athletes"
          className="field-select"
          value={scope}
          onPointerEnter={load}
          onFocus={load}
          onChange={(e) => {
            setScope(e.target.value as Scope);
            if (e.target.value !== "current") load();
          }}
        >
          <option value="current">Current team</option>
          <option value="alumni">Alumni</option>
          <option value="all">Everyone</option>
        </select>
        <select
          aria-label="Filter by event"
          className="field-select"
          value={eventId}
          onChange={(e) => setEventId(e.target.value)}
        >
          <option value="">All Events</option>
          {eventOpts
            .filter((e) => !isXcEventId(e.event_id))
            .map((e) => (
              <option key={e.event_id} value={e.event_id}>
                {e.event_name}
              </option>
            ))}
          {eventOpts.some((e) => isXcEventId(e.event_id)) && (
            <optgroup label="Cross Country">
              {eventOpts
                .filter((e) => isXcEventId(e.event_id))
                .map((e) => (
                  <option key={e.event_id} value={e.event_id}>
                    {e.event_name}
                  </option>
                ))}
            </optgroup>
          )}
        </select>
        {scope === "current" && (
          <select
            aria-label="Filter by class year"
            className="field-select"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          >
            <option value="">All Grades</option>
            <option value="1">First-Years</option>
            <option value="2">Sophomores</option>
            <option value="3">Juniors</option>
            <option value="4">Seniors</option>
            <option value="5">Grad Students</option>
          </select>
        )}
        <select
          aria-label="Filter by gender"
          className="field-select"
          value={sex}
          onChange={(e) => setSex(e.target.value)}
        >
          <option value="">All Genders</option>
          <option value="m">Men</option>
          <option value="f">Women</option>
        </select>
      </PageHeader>

      {waiting ? (
        <p className="mb-4 text-sm text-fg-muted" role="status">
          {failed ? (
            <>
              Couldn&apos;t load the alumni.{" "}
              <button type="button" onClick={load} className="text-link hover:underline">
                Try again
              </button>
            </>
          ) : (
            "Loading alumni…"
          )}
        </p>
      ) : (
        <p className="mb-4 text-sm text-fg-muted">
          {countLabel(visible.length)}
          {selectedEvent ? ` · ranked by ${selectedEvent.event_name} PB` : ""}
        </p>
      )}

      {waiting ? null : visible.length === 0 ? (
        <EmptyState icon={SearchX} title="Nobody fits that combo">
          <button
            type="button"
            onClick={() => {
              setEventId("");
              setYear("");
              setSex("");
            }}
            className="mt-1 rounded-md border border-border px-3 py-1 font-medium text-fg transition-transform hover:bg-surface active:scale-95"
          >
            Clear filters
          </button>
        </EmptyState>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {visible.map((e, i) => {
            const a = e.athlete;
            const name = `${a.nickname ? a.nickname : a.first_name} ${a.last_name}`;
            const mark = selectedEvent
              ? e.marks[selectedEvent.event_id]
              : null;
            return (
              <Link key={a.athlete_id} href={`/athlete/${a.athlete_id}`} className="block">
                <Card interactive className="h-full overflow-hidden">
                  <div className="relative aspect-3/4 bg-surface">
                    <AthletePhoto
                      athlete={a}
                      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                    />
                    {e.recentBest && (
                      <span
                        title="Most recent result was a personal best"
                        className="absolute right-2 top-2 h-3 w-3 rounded-full bg-pb ring-2 ring-white"
                      />
                    )}
                  </div>
                  <div className="p-3">
                    <h2 className="font-semibold leading-tight text-fg">{name}</h2>
                    <p className="mt-1.5">
                      <span className="chip">
                        {isFormerAthlete(a)
                          ? alumniLabel(a)
                          : YEAR_LABEL[a.year] ?? `Year ${a.year}`}
                      </span>
                    </p>

                    {selectedEvent ? (
                      <p className="mt-2 font-mono text-sm tabular-nums text-fg">
                        {isXcEventId(selectedEvent.event_id)
                          ? formatXcTime(mark as number)
                          : formatMark(mark as number, markKind(selectedEvent.event_id))}{" "}
                        <span className="text-fg-subtle">#{i + 1}</span>
                      </p>
                    ) : e.specialties.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {e.specialties.map((id) => (
                          <span
                            key={id}
                            className="rounded-full border border-border bg-surface px-1.5 py-0.5 text-2xs font-medium text-fg-muted"
                          >
                            {eventName.get(id) ?? id}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default RosterClient;
