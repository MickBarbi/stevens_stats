// A meet page's result list, track and cross country alike.
//
// Phones: name and mark on the first line, the place and chips under them.
// Wider: one row in shared columns, name | place | extras | badges | mark,
// so each column lines up down the list and the marks line up at the right.
// Extras are the cross country honor and scoring note; track has none.

// static class names (Tailwind reads them from here), by number of extras
const LIST_COLS: Record<number, string> = {
  0: "sm:grid-cols-[auto_auto_minmax(0,1fr)_auto]",
  2: "sm:grid-cols-[auto_auto_auto_auto_minmax(0,1fr)_auto]",
};
const ROW_SPAN: Record<number, string> = { 0: "sm:col-span-4", 2: "sm:col-span-6" };
const EXTRA_ORDER = ["sm:order-3", "sm:order-4"];

export function ResultList({ extras = 0, children }: { extras?: 0 | 2; children: React.ReactNode }) {
  return (
    <ul
      className={`divide-y divide-border overflow-hidden rounded-card border border-border bg-surface-raised sm:grid sm:gap-x-3 ${LIST_COLS[extras]}`}
    >
      {children}
    </ul>
  );
}

export function ResultRow({
  name,
  place,
  extras = [],
  badges,
  mark,
  below,
  pb = false,
}: {
  name: React.ReactNode;
  place: React.ReactNode;
  extras?: React.ReactNode[]; // as many as the list's `extras`
  badges: React.ReactNode;
  mark: React.ReactNode;
  below?: React.ReactNode; // a relay's legs, on a line of their own
  pb?: boolean; // the green edge of a personal best
}) {
  return (
    <li
      className={`grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 px-4 py-2.5 sm:grid-cols-subgrid ${
        ROW_SPAN[extras.length]
      } ${pb ? "feed-pb" : ""}`}
    >
      <span className="min-w-0 font-medium text-fg sm:order-1">{name}</span>
      <span className="col-start-2 row-start-1 text-right font-mono tabular-nums text-fg sm:order-9 sm:col-start-auto sm:row-start-auto">
        {mark}
      </span>
      <span className="col-span-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 sm:contents">
        {/* an empty cell takes no gap on phones; wider, it holds its column */}
        <span className="empty:hidden sm:order-2 sm:empty:block">{place}</span>
        {extras.map((x, i) => (
          <span key={i} className={`empty:hidden sm:empty:block ${EXTRA_ORDER[i]}`}>
            {x}
          </span>
        ))}
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1 sm:order-8">{badges}</span>
      </span>
      {below && <span className="col-span-2 text-sm leading-relaxed sm:order-10 sm:col-span-full">{below}</span>}
    </li>
  );
}
