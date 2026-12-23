"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shuffle } from "lucide-react";

/** "Random clipping": opens a clipping picked at random, from `ids` when given
 *  (the archive page passes what its filters show), else from every clipping
 *  in the search index, so pages that don't carry the list stay light. */
export default function RandomClipping({
  ids,
  className = "",
}: {
  ids?: string[];
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const go = async () => {
    let pool = ids;
    if (!pool) {
      setBusy(true);
      try {
        const res = await fetch("/search-index.json");
        const data = (await res.json()) as { clips?: { id: string }[] };
        pool = (data.clips ?? []).map((c) => c.id);
      } catch {
        pool = [];
      }
      setBusy(false);
    }
    if (!pool.length) return router.push("/history/archives");
    router.push(`/history/archives/${pool[Math.floor(Math.random() * pool.length)]}`);
  };

  return (
    <button
      type="button"
      onClick={go}
      disabled={busy || ids?.length === 0}
      className={`inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-raised px-3 py-2 text-sm font-medium text-fg transition-colors hover:border-link disabled:opacity-50 ${className}`}
    >
      <Shuffle className="h-4 w-4 text-brand-ink" aria-hidden />
      Random clipping
    </button>
  );
}
