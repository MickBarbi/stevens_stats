"use client";

import { useState } from "react";
import Link from "@/components/ui/Link";
import { ChevronDown } from "lucide-react";
import type { CoachAssistant } from "@/lib/data";

/** Click-to-expand chips for a head coach's assistants — no hover dependency, so it works on touch. */
export default function AssistantChips({ assistants }: { assistants: CoachAssistant[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const open = openIndex != null ? assistants[openIndex] : null;

  return (
    <div className="mt-3">
      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-fg-muted">
        Assistant Coaches <span className="font-normal normal-case">(tap for bio)</span>
      </h3>
      <div className="flex flex-wrap gap-2">
        {assistants.map((a, i) => {
          const isOpen = openIndex === i;
          return (
            <button
              key={a.name}
              type="button"
              onClick={() => setOpenIndex(isOpen ? null : i)}
              aria-expanded={isOpen}
              className={`chip cursor-pointer transition-colors hover:bg-brand hover:text-brand-fg hover:border-brand active:scale-95 ${
                isOpen ? "bg-brand text-brand-fg border-brand" : ""
              }`}
            >
              {a.name}
              <span className={isOpen ? "" : "text-fg-subtle"}>· {a.years_label}</span>
              <ChevronDown
                className={`h-3 w-3 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`}
                aria-hidden
              />
            </button>
          );
        })}
      </div>
      {open && (
        <div className="mt-2 rounded-md border border-border bg-surface px-3 py-2 text-sm text-fg-muted">
          <p>{open.bio ?? "No further info found."}</p>
          {open.athlete_id != null && (
            <Link
              href={`/athlete/${open.athlete_id}`}
              className="mt-1 inline-block text-link hover:underline"
            >
              View athlete profile →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
