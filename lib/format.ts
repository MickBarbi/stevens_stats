// Mark display. Marks are stored unit-less; how to render one depends on the
// event: running events are seconds (shown as m:ss.hh over a minute, else
// ss.hh), field events are metres (always 2 dp), the multi-events are integer
// points. The event-id ranges match HIGHER_IS_BETTER_EVENTS in the scraper.

export type MarkKind = "time" | "distance" | "points";

export const markKind = (eventId: number): MarkKind => {
  if (eventId >= 27 && eventId <= 29) return "points"; // pentathlon / heptathlon / decathlon
  if (eventId >= 18 && eventId <= 26) return "distance"; // jumps + throws
  return "time";
};

export const formatMark = (
  value: number | string | null | undefined,
  kind: MarkKind = "time"
): string => {
  if (value === null || value === undefined || value === "-" || value === "") return "-";
  const n = Number(value);
  if (!Number.isFinite(n)) return "-";

  if (kind === "points") return String(Math.round(n));
  if (kind === "time" && n >= 60) {
    const minutes = Math.floor(n / 60);
    return `${minutes}:${(n - minutes * 60).toFixed(2).padStart(5, "0")}`;
  }
  return n.toFixed(2);
};

/** A top-10 list mark as written on the list ("1:52.34", "21.52",
 *  "4321 pts") -> the unit-less number performances.json uses. */
export const listMarkValue = (raw: string): number => {
  const t = String(raw).replace(/[^\d:.]/g, "");
  if (t.includes(":")) {
    const [m, s] = t.split(":");
    return Number(m) * 60 + Number(s);
  }
  return Number(t);
};

/** How much a best improved on the one before: "−0.31" (time), "+12 cm" /
 *  "+1.05 m" (distance), "+91 pts" (multis). `d` is the positive gap. */
export const improvementLabel = (d: number, kind: MarkKind): string => {
  if (kind === "points") return `+${Math.round(d)} pts`;
  if (kind === "distance") return d < 1 ? `+${Math.round(d * 100)} cm` : `+${d.toFixed(2)} m`;
  return `−${formatMark(d, "time")}`;
};

/** "1500 Meters" -> "1500m", "60 Hurdles" -> "60m Hurdles", "4x400 Relay"
 *  stays; "Mile", "High Jump" etc. are already short. */
export const shortEventName = (name: string): string =>
  name
    .replace(/^([\d,]+) Meters$/, "$1m")
    .replace(/^(\d+) (Hurdles|Steeplechase)$/, "$1m $2");

/** 1 -> "1st", 2 -> "2nd", 13 -> "13th", 22 -> "22nd". */
/** "1 race", "3 races"; `many` for an irregular plural. */
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

export const ordinal = (n: number): string => {
  const t = n % 100;
  const s = t >= 11 && t <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
};
