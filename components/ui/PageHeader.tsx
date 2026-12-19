import { ReactNode } from "react";

/** Page title + an optional slot for filter controls, on one line. `share`
 *  (a ShareButton) sits beside the title, on its line even on a phone. */
export default function PageHeader({
  title,
  share,
  as: Heading = "h1",
  children,
}: {
  title: string;
  as?: "h1" | "h2"; // h2 when the page already has its h1 (the home page)
  share?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="flex grow items-start justify-between gap-3 sm:grow-0">
        <Heading className="page-title">{title}</Heading>
        {share ? <div className="mt-1 shrink-0">{share}</div> : null}
      </div>
      {children ? <div className="flex flex-wrap gap-3">{children}</div> : null}
    </div>
  );
}
