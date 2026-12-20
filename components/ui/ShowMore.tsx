"use client";

import { useRef, useState, type ReactNode } from "react";

/** Wraps a long server-rendered list: children marked `.show-more-extra` stay
 *  hidden (CSS in globals.css) until the reader asks for them. The list stays
 *  one element, so a grid's columns line up across the hidden rows too.
 *  Or swap whole lists: `.show-more-preview` shows until opened,
 *  `.show-more-full` after (pass `more` / `less` for the button's words). */
export default function ShowMore({
  hidden,
  noun = "results",
  more,
  less = "Show fewer",
  children,
}: {
  hidden: number; // how many rows are tucked away
  noun?: string;
  more?: string; // the button's words while closed
  less?: string; // ...and once open
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const toggle = () => {
    setOpen(!open);
    // closing a long list from its foot: bring its top back into view, rather
    // than leave the reader far down the page
    const el = ref.current;
    if (open && el && el.getBoundingClientRect().top < 0) {
      requestAnimationFrame(() => el.scrollIntoView({ block: "start" }));
    }
  };
  return (
    <div
      ref={ref}
      className="show-more scroll-mt-[calc(140px+env(safe-area-inset-top))]"
      data-open={open || undefined}
    >
      {children}
      {hidden > 0 && (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className="mt-2 inline-flex min-h-6 items-center text-sm text-link hover:underline"
        >
          {open ? less : more ?? `Show ${hidden} more ${noun}`}
        </button>
      )}
    </div>
  );
}
