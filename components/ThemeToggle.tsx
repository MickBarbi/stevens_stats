"use client";

import { useEffect } from "react";
import { Sun, Moon, Monitor } from "lucide-react";
import { useClientValue } from "@/lib/useClientValue";

type Mode = "system" | "light" | "dark";
const CYCLE: Mode[] = ["system", "light", "dark"];
const LABEL: Record<Mode, string> = { system: "System", light: "Light", dark: "Dark" };

const resolve = (mode: Mode): "light" | "dark" => {
  if (mode !== "system") return mode;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};

const applyMode = (mode: Mode) => {
  document.documentElement.setAttribute("data-theme", resolve(mode));
};

const readMode = (): Mode => (localStorage.getItem("theme") as Mode | null) ?? "system";

// Every toggle on the page (header and menu) follows the saved choice.
const CHANGE = "themechange";
const subscribe = (onChange: () => void) => {
  window.addEventListener(CHANGE, onChange);
  return () => window.removeEventListener(CHANGE, onChange);
};

/** Cycles system -> light -> dark. `header`: an icon button on the maroon
 *  bar (desktop). `menu`: a labelled row in the phone/tablet menu, which
 *  keeps the header to search + menu. */
export default function ThemeToggle({
  variant = "header",
  tabIndex,
}: {
  variant?: "header" | "menu";
  tabIndex?: number;
}) {
  const mode = useClientValue<Mode>(readMode, "system", subscribe);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = () => {
      if (readMode() === "system") applyMode("system");
    };
    mq.addEventListener("change", onSystemChange);
    return () => mq.removeEventListener("change", onSystemChange);
  }, []);

  const cycle = () => {
    const next = CYCLE[(CYCLE.indexOf(mode) + 1) % CYCLE.length];
    if (next === "system") localStorage.removeItem("theme");
    else localStorage.setItem("theme", next);
    applyMode(next);
    window.dispatchEvent(new Event(CHANGE));
  };

  const Icon = mode === "light" ? Sun : mode === "dark" ? Moon : Monitor;

  if (variant === "menu") {
    return (
      <button
        type="button"
        onClick={cycle}
        tabIndex={tabIndex}
        aria-label={`Theme: ${mode}. Click to switch.`}
        className="flex w-full items-center justify-between rounded-md px-3 py-2.5 text-base text-fg transition-colors hover:bg-surface"
      >
        Theme
        <span className="inline-flex items-center gap-2 text-sm text-fg-muted">
          <Icon className="h-4 w-4" aria-hidden />
          {LABEL[mode]}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={cycle}
      tabIndex={tabIndex}
      title={`Theme: ${mode}`}
      aria-label={`Theme: ${mode}. Click to switch.`}
      className="inline-flex h-9 w-9 items-center justify-center rounded-md text-brand-fg transition-colors hover:bg-white/10"
    >
      <Icon className="h-5 w-5" aria-hidden />
    </button>
  );
}
