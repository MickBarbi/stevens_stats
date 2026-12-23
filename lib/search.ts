// Tiny bridge so the navbar buttons can open the command palette without a
// context provider. CommandPalette listens for this event; anything can fire it.
export const SEARCH_EVENT = "stevens:open-search";

export const openSearch = () => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(SEARCH_EVENT));
  }
};

/** Accents off ("José" → "Jose"), so a search typed without them still
 *  matches. */
export const stripAccents = (s: string): string => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
