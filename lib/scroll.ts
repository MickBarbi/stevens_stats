// Scroll an element to the top of the view: smoothly, unless the visitor
// asks for reduced motion. Client-only (it reads window).
export const scrollToEl = (el: Element | null | undefined): void => {
  if (!el) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
};
