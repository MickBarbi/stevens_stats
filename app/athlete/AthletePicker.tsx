"use client";

import { useState } from "react";
import { Menu } from "@headlessui/react";
import { ChevronDown } from "lucide-react";
import type { AthleteListItem } from "@/lib/publicData";

// The list is a shared static file (/athlete-list.json), fetched once when the
// picker is first pointed at or opened, rather than embedded in every profile
// page (it was ~80 KB of each, and Vercel bills page reads by size).
let listPromise: Promise<AthleteListItem[]> | null = null;
const loadList = () =>
  (listPromise ??= fetch("/athlete-list.json")
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .catch((e) => {
      listPromise = null; // let a later open retry
      throw e;
    }));

const AthletePicker = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [athletes, setAthletes] = useState<AthleteListItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => {
    if (athletes) return;
    loadList().then(
      (list) => {
        setAthletes(list);
        setFailed(false);
      },
      () => setFailed(true)
    );
  };

  const filtered = (athletes ?? []).filter((a) =>
    a.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <Menu as="div" className="relative inline-block w-64 text-left">
      {/* navigation, not the page's main action: a quiet field, not a maroon
          button competing with the profile below it */}
      <Menu.Button
        onPointerEnter={load}
        onFocus={load}
        onClick={load}
        className="inline-flex w-full items-center justify-between rounded-md border border-border bg-surface-raised px-4 py-2 text-sm text-fg-muted transition-colors hover:border-(--border-hover) hover:text-fg">
        Select an Athlete
        <ChevronDown className="ml-2 h-4 w-4" aria-hidden />
      </Menu.Button>
      <Menu.Items className="card absolute left-0 z-20 mt-2 w-full origin-top-right overflow-hidden focus:outline-hidden">
        <div className="p-2">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search athlete..."
            aria-label="Search athletes"
            className="w-full rounded-md border border-border bg-surface px-2 py-1 text-sm text-fg outline-hidden focus:border-link"
          />
        </div>
        <div className="max-h-64 overflow-y-auto">
          {filtered.length > 0 ? (
            filtered.map((a) => (
              <Menu.Item key={a.id}>
                {({ active }) => (
                  <a
                    href={`/athlete/${a.id}`}
                    className={`flex items-center justify-between gap-2 px-4 py-2 text-sm ${
                      active ? "bg-surface text-fg" : "text-fg-muted"
                    }`}
                  >
                    {a.name}
                    {a.alum && (
                      <span className="shrink-0 rounded-full border border-current px-1.5 text-2xs font-semibold uppercase text-fg-subtle">
                        alum
                      </span>
                    )}
                  </a>
                )}
              </Menu.Item>
            ))
          ) : (
            <div className="px-4 py-2 text-sm text-fg-subtle">
              {athletes
                ? "No athletes found."
                : failed
                  ? "Couldn't load the list. Close and try again."
                  : "Loading athletes…"}
            </div>
          )}
        </div>
      </Menu.Items>
    </Menu>
  );
};

export default AthletePicker;
