// Which meets are championships, from the meet's name. Pure (no data
// imports), so the data module, lib/championships.ts and client code can all
// use it.

export type ChampLevel = "national" | "region" | "conference";

export type ChampMeet = {
  level: ChampLevel;
  org: string; // "NCAA DIII", "ECAC DIII", "AARTFC", "MAC", "Empire 8", "CTC"
  label: string; // "MAC Outdoor"
};

// Entry lists and the like ("ECAC DIII Indoor Championships Event
// Declarations") carry a championship's name but aren't a race.
const NOT_A_CHAMPIONSHIP = /declaration|entr(y|ies)|challenge|invit|qualifier|last chance/i;

export const ORGS: { re: RegExp; org: string; level: ChampLevel }[] = [
  { re: /\bNCAA\b/i, org: "NCAA DIII", level: "national" },
  { re: /\bECAC\b/i, org: "ECAC DIII", level: "region" },
  { re: /\bAARTFC\b|All[- ]Atlantic Region/i, org: "AARTFC", level: "region" },
  { re: /\bMAC\b|Middle Atlantic Conference/i, org: "MAC", level: "conference" },
  { re: /\bEmpire 8\b/i, org: "Empire 8", level: "conference" },
  { re: /\bCTC\b|Collegiate Track Conference/i, org: "CTC", level: "conference" },
];

/** The championship a meet is, from its name, or null for any other meet. */
export const championshipOf = (meetName: string, season: string): ChampMeet | null => {
  if (!/champ/i.test(meetName) || NOT_A_CHAMPIONSHIP.test(meetName)) return null;
  const o = ORGS.find((x) => x.re.test(meetName));
  if (!o) return null;
  const indoor = /\bindoor\b/i.test(meetName) || (!/\boutdoor\b/i.test(meetName) && season === "i");
  return { level: o.level, org: o.org, label: `${o.org} ${indoor ? "Indoor" : "Outdoor"}` };
};

/** The championship an XC meet is, from its name, or null for any other
 *  meet. Labels: "MAC XC", "Empire 8 XC", "ECAC DIII XC", "NCAA DIII XC";
 *  an NCAA regional ("… Atlantic / Metro Region …") is "NCAA Regional XC",
 *  at region level. TFRRS names a few old meets loosely ("CTC's", 2009),
 *  so XC_CHAMPIONSHIP_IDS names those by meet id. */
export const xcChampionshipOf = (meetName: string, meetId?: number): ChampMeet | null => {
  const byId = meetId != null ? XC_CHAMPIONSHIP_IDS[meetId] : undefined;
  const name = byId ?? meetName;
  if (!/champ/i.test(name) || NOT_A_CHAMPIONSHIP.test(name)) return null;
  if (/\bNCAA\b/i.test(name) && /\bregion(al)?\b/i.test(name)) {
    return { level: "region", org: "NCAA DIII", label: "NCAA Regional XC" };
  }
  const o = ORGS.find((x) => x.re.test(name));
  if (!o) return null;
  return { level: o.level, org: o.org, label: `${o.org} XC` };
};

// XC meets whose TFRRS name doesn't say what they are (id -> a name that does).
const XC_CHAMPIONSHIP_IDS: Record<number, string> = {
  2125: "CTC Cross Country Championships", // 2009, "CTC's"
  // "Empire Eight" (spelled out): the shared ORGS pattern only knows
  // "Empire 8", and widening it would also touch track meets.
  4747: "Empire 8 Cross Country Championship", // 2012
};
