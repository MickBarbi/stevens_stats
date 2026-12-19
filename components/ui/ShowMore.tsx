"use client";

import { useState, type ReactNode } from "react";

/** Wraps a long server-rendered list: children marked `.show-more-extra` stay
 *  hidden (CSS in globals.css) until the reader asks for them. The list stays
 *  one element, so a grid's columns line up across the hidden rows too. */
export default function ShowMore({
  hidden,
  noun = "results",
  children,
}: {
  hidden: number; // how many rows are tucked away
  noun?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="show-more" data-open={open || undefined}>
      {children}
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="mt-2 inline-flex min-h-6 items-center text-sm text-link hover:underline"
        >
          {open ? "Show fewer" : `Show ${hidden} more ${noun}`}
        </button>
      )}
    </div>
  );
}
