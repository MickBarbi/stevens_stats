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
