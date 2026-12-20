// Blog posts and program history (coaches, notable alumni).
// Part of lib/data: read at build time, server only (see index.ts).

import { type BlogPost, type Coach, type NotableAlumnus, blogPosts, coaches, notableAlumni } from "./core";

// ---- Blog ------------------------------------------------------------------
export const sortedPosts = (): BlogPost[] =>
  [...blogPosts].sort((a, b) => b.created_on.localeCompare(a.created_on));

export const getPost = (id: number): BlogPost | null =>
  blogPosts.find((p) => p.post_id === id) ?? null;

// ---- Program history --------------------------------------------------------
// Most recent first — visitors care about the current/last coach more than
// the earliest one, and it puts the still-active entry at the top.
export const sortedCoaches = (): Coach[] =>
  [...coaches].sort((a, b) => b.start_year - a.start_year);

export const sortedAlumni = (): NotableAlumnus[] =>
  [...notableAlumni].sort((a, b) => a.sort_year - b.sort_year);
