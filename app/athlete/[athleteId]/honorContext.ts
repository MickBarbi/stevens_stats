"use client";

// The honor a result earned (a title, All-American, an XC All-Conference
// team ...), shown as a chip on its row in the results log, the same as the
// home page and meet pages. Built from the championship finishes the profile
// already has.

import { createContext, useContext } from "react";
import type { ChampFinish } from "@/lib/championships";

/** The honor a championship finish earned, or null. */
export const finishHonor = (f: ChampFinish): string | null => {
  if (f.final && f.place === 1) return f.meet.level === "national" ? "National Champion" : "Champion";
  if (f.xc) return f.xc.honor;
  if (f.meet.level === "national" && f.final && f.place <= 8) return "All-American";
  return null;
};

export type HonorLookup = {
  perf: Map<number, string>; // track result, by performance id
  relay: Map<string, string>; // "meet|4x400 Relay"
  xc: Map<number, string>; // cross country, by meet id
};

export const buildHonors = (finishes: ChampFinish[]): HonorLookup => {
  const out: HonorLookup = { perf: new Map(), relay: new Map(), xc: new Map() };
  for (const f of finishes) {
    const h = finishHonor(f);
    if (!h) continue;
    if (f.xc) out.xc.set(Number(f.key.slice(3)), h);
    else if (f.relay) out.relay.set(f.key, h);
    else if (f.performance_id != null) out.perf.set(f.performance_id, h);
  }
  return out;
};

export const HonorContext = createContext<HonorLookup>({ perf: new Map(), relay: new Map(), xc: new Map() });
export const useHonors = () => useContext(HonorContext);
