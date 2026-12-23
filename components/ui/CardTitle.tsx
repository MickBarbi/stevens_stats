import type { LucideIcon } from "lucide-react";

/** The title of a home-page card ("Next meet", "Latest meet"): small
 *  capitals with the card's icon, a step up from the labels inside it. */
export default function CardTitle({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-base font-bold uppercase tracking-wide text-fg">
      <Icon className="h-[1.1rem] w-[1.1rem] text-brand-ink" aria-hidden />
      {children}
    </h2>
  );
}
