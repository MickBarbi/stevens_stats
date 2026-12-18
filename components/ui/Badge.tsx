export type BadgeKind = "pb" | "sb" | "sr" | "top10" | "mac" | "aartfc";

const CONFIG: Record<BadgeKind, { label: string; title: string; color: string }> = {
  pb: { label: "PB", title: "Personal best", color: "text-pb" },
  sb: { label: "SB", title: "Season best", color: "text-sb" },
  sr: { label: "SR", title: "School record", color: "text-brand" },
  top10: { label: "Top 10", title: "All-time top-10 mark", color: "text-brand" },
  mac: { label: "MAC Q", title: "Meets the MAC qualifying standard", color: "text-mac" },
  aartfc: { label: "AARTFC Q", title: "Meets the AARTFC qualifying standard", color: "text-aartfc" },
};

export default function Badge({
  kind,
  label,
  title,
  past = false,
}: {
  kind: BadgeKind;
  label?: string; // override the kind's text, e.g. "#4 all-time"
  title?: string;
  past?: boolean; // a best that has since been beaten: dashed and faded
}) {
  const c = { ...CONFIG[kind], ...(label && { label }), ...(title && { title }) };
  return (
    <span
      title={c.title}
      className={`inline-flex items-center rounded-full border border-current px-1.5 ${past ? "border-dashed opacity-60" : ""} py-px text-[0.65rem] font-bold uppercase leading-none tracking-wide ${c.color}`}
    >
      {c.label}
    </span>
  );
}
