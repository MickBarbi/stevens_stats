/** "First Team All-Conference" -> "1st Team All-Conf" */
export const shortHonor = (honor: string): string =>
  honor
    .replace(/^(First|Second|Third) Team/, (_, w: string) => `${{ First: "1st", Second: "2nd", Third: "3rd" }[w]} Team`)
    .replace(/All-Conference$/, "All-Conf");

/** An honor as a chip (a track or cross country title, an XC team), all in gold so every one reads as an
 *  honor: titles, All-American, All-Region and First Team All-Conference
 *  filled; Second Team a pale gold wash; Third Team gold-outlined. The three
 *  teams read apart without medal colours (silver and bronze already mean
 *  2nd and 3rd place). */
export default function HonorChip({ honor }: { honor: string }) {
  const tier = /^Second Team/.test(honor)
    ? "border-gold-edge bg-gold/30 text-fg"
    : /^Third Team/.test(honor)
      ? "border-gold-edge text-fg"
      : "border-gold-edge bg-gold text-gold-fg";
  const short = shortHonor(honor);
  return (
    <span
      title={honor}
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-1.5 py-px text-2xs font-bold uppercase leading-none tracking-wide ${tier}`}
    >
      {short}
    </span>
  );
}
