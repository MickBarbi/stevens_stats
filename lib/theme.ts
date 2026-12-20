// The site theme, in one place: the saved choice (localStorage "theme":
// "light" | "dark", absent = follow the system) and how it becomes
// <html data-theme>. Used by the pre-paint script in app/layout.tsx and by
// <ThemeToggle>. data-theme is the only thing that turns dark mode on
// (globals.css has no @media copy of the dark tokens), so it is always set,
// even when storage throws (private mode, blocked cookies).

export type ThemeMode = "system" | "light" | "dark";

/** The saved mode; with `apply`, also sets <html data-theme> from it.
 *  Self-contained on purpose (no imports, no outer names): layout.tsx
 *  inlines this function's own source as the pre-paint script. */
export function savedTheme(apply: boolean): ThemeMode {
  let mode: ThemeMode = "system";
  try {
    const s = localStorage.getItem("theme");
    if (s === "light" || s === "dark") mode = s;
  } catch {}
  if (apply) {
    const dark =
      mode === "dark" ||
      (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  }
  return mode;
}

/** The <head> script: applies the saved theme before first paint, no flash. */
export const themeScript = `(${savedTheme.toString()})(true);`;

/** Save a choice ("system" clears it) and apply it. */
export const saveTheme = (mode: ThemeMode) => {
  try {
    if (mode === "system") localStorage.removeItem("theme");
    else localStorage.setItem("theme", mode);
  } catch {}
  // read back rather than trust `mode`: if storage threw, the page shows
  // what a reload would
  savedTheme(true);
};
