/** A cross country honor as a chip. Titles, All-American, All-Region and
 *  First Team All-Conference are gold-filled; Second Team is gold-outlined;
 *  Third Team plain, so the three teams read apart without medal colours
 *  (silver and bronze already mean 2nd and 3rd place). */
export default function XcHonorChip({ honor }: { honor: string }) {
  const tier = /^Second Team/.test(honor)
    ? "border-gold-edge text-fg"
    : /^Third Team/.test(honor)
      ? "border-border text-fg-muted"
      : "border-gold-edge bg-gold text-gold-fg";
  // "First Team All-Conference" -> "1st Team All-Conf" (the full name on hover)
  const short = honor
    .replace(/^(First|Second|Third) Team/, (_, w: string) => `${{ First: "1st", Second: "2nd", Third: "3rd" }[w]} Team`)
    .replace(/All-Conference$/, "All-Conf");
  return (
    <span
      title={honor}
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-1.5 py-px text-2xs font-bold uppercase leading-none tracking-wide ${tier}`}
    >
      {short}
    </span>
  );
}
