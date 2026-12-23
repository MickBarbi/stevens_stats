"use client";

import type { ReactNode } from "react";
import { scrollToEl } from "@/lib/scroll";

/** A link to a section further down the same page that glides there (like the
 *  History jump chips) instead of jumping. Plain jump with reduced motion, and
 *  still a real #anchor link without JS. */
export default function JumpLink({
  to,
  className,
  children,
}: {
  to: string; // the target element's id
  className?: string;
  children: ReactNode;
}) {
  return (
    <a
      href={`#${to}`}
      className={className}
      onClick={(e) => {
        const el = document.getElementById(to);
        if (!el) return;
        e.preventDefault();
        scrollToEl(el);
        history.replaceState(null, "", `#${to}`);
      }}
    >
      {children}
    </a>
  );
}
