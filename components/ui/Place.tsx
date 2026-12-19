import { ordinal } from "@/lib/format";

// Medal fills read on both themes (dark text on a light metal); the
// colours are tokens in globals.css.
export const MEDAL_FILL: Record<number, string> = {
  1: "border-gold-edge bg-gold text-gold-fg",
  2: "border-silver-edge bg-silver text-silver-fg",
  3: "border-bronze-edge bg-bronze text-bronze-fg",
};

/** A finishing place: "1st" in gold, "2nd" silver, "3rd" bronze, the rest
 *  plain. A place in the prelims (didn't make the final) gets a "P" and no
 *  medal. */
export default function Place({
  place,
  prelim = false,
}: {
  place: number | null | undefined;
  prelim?: boolean;
}) {
  if (place == null) return null;
  const medal = !prelim && MEDAL_FILL[place];
  return (
    <span
      title={prelim ? `${ordinal(place)} in the prelims` : `${ordinal(place)} place`}
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-1.5 py-px text-2xs font-semibold leading-none tabular-nums ${
        medal || "border-border text-fg-muted"
      }`}
    >
      {ordinal(place)}
      {prelim && <span className="ml-0.5 font-normal text-fg-subtle">P</span>}
    </span>
  );
}
