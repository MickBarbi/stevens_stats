import { ordinal } from "@/lib/format";

// Medal fills read on both themes (dark text on a light metal).
export const MEDAL_FILL: Record<number, string> = {
  1: "border-[#d9a400] bg-[#f2c230] text-[#3b2a00]",
  2: "border-[#aeb4bd] bg-[#d4d8de] text-[#262a30]",
  3: "border-[#bf7a45] bg-[#dc9a68] text-[#3a1d08]",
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
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-1.5 py-px text-[0.7rem] font-semibold leading-none tabular-nums ${
        medal || "border-border text-fg-muted"
      }`}
    >
      {ordinal(place)}
      {prelim && <span className="ml-0.5 font-normal text-fg-subtle">P</span>}
    </span>
  );
}
