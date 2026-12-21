export type BadgeKind = "pb" | "sb" | "cb" | "sr" | "top10" | "mac" | "aartfc";

// A school record is the biggest thing a badge can say, so it's the one
// filled badge (the rest are outlined) and spelled out.
const CONFIG: Record<BadgeKind, { label: string; title: string; color: string }> = {
  pb: { label: "PB", title: "Personal best", color: "text-pb" },
  sb: { label: "SB", title: "Season best", color: "text-sb" },
  cb: { label: "CB", title: "Course best: fastest on this course at this distance", color: "text-cb" },
  sr: { label: "School record", title: "School record", color: "border-brand bg-brand text-brand-fg" },
  top10: { label: "Top 10", title: "All-time top-10 mark", color: "text-brand-ink" },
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
  past?: boolean; // a best that has since been beaten: dashed and grey (not faded: opacity broke contrast)
}) {
  const c = { ...CONFIG[kind], ...(label && { label }), ...(title && { title }) };
  return (
    <span
      title={c.title}
      className={`pill font-bold uppercase tracking-wide ${
        kind === "sr" ? "" : "border-current"
      } ${past ? "border-dashed text-fg-subtle" : c.color}`}
    >
      {c.label}
    </span>
  );
}
