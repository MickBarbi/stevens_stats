// A meet page's result list, track and cross country alike.
//
// Phones: name and mark on the first line, the place and chips under them.
// Wider: one row in shared columns, name | place | extras | badges | mark,
// so each column lines up down the list and the marks line up at the right.
// Extras are the cross country honor and scoring note; track has none.

// The classes are named in globals.css (rr-*): a meet page has hundreds of
// rows, and every class name is sent twice per page view.
// static class names (Tailwind reads them from here), by number of extras
const LIST_COLS: Record<number, string> = { 0: "rr-list-0", 2: "rr-list-2" };
const ROW_SPAN: Record<number, string> = { 0: "rr-row-0", 2: "rr-row-2" };
const EXTRA_ORDER = ["sm:order-3", "sm:order-4"];

export function ResultList({ extras = 0, children }: { extras?: 0 | 2; children: React.ReactNode }) {
  return (
    <ul className={`rr-list ${LIST_COLS[extras]}`}>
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
    <li className={`rr-row ${ROW_SPAN[extras.length]}${pb ? " feed-pb" : ""}`}>
      <span className="rr-name">{name}</span>
      <span className="rr-mark">{mark}</span>
      <span className="rr-chips">
        <span className="rr-cell sm:order-2">{place}</span>
        {extras.map((x, i) => (
          <span key={i} className={`rr-cell ${EXTRA_ORDER[i]}`}>
            {x}
          </span>
        ))}
        <span className="rr-badges">{badges}</span>
      </span>
      {below && <span className="rr-below">{below}</span>}
    </li>
  );
}
