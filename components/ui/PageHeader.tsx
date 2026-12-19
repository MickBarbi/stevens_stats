import { ReactNode } from "react";

/** Page title + an optional slot for filter controls, on one line. `share`
 *  (a ShareButton) sits beside the title, on its line even on a phone. */
export default function PageHeader({
  title,
  share,
  children,
}: {
  title: string;
  share?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="flex grow items-start justify-between gap-3 sm:grow-0">
        <h1 className="page-title">{title}</h1>
        {share ? <div className="mt-1 shrink-0">{share}</div> : null}
      </div>
      {children ? <div className="flex flex-wrap gap-3">{children}</div> : null}
    </div>
  );
}
