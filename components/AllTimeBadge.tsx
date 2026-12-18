import Badge from "@/components/ui/Badge";

/** "SR" for a school record, "#N all-time" for any other all-time top-10 mark.
 *  A mark that isn't on the hand-kept list yet says so in its tooltip. */
export default function AllTimeBadge({
  rank,
  pending,
}: {
  rank: number | null;
  pending: boolean;
}) {
  if (rank == null) return null;
  const note = pending ? " (not on the official list yet)" : "";
  return rank === 1 ? (
    <Badge kind="sr" title={`School record${note}`} />
  ) : (
    <Badge kind="top10" label={`#${rank} all-time`} title={`All-time top-10 mark${note}`} />
  );
}
