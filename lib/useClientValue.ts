"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/** A value only the browser knows (today's date, the platform, localStorage,
 *  the URL). Pages are prerendered, so the server — and hydration — use
 *  `serverValue`; React then re-renders with `read()`, with no hydration
 *  mismatch and no setState-in-an-effect. `read` must return a primitive (or
 *  the same object each call). Pass `subscribe` if the value can change while
 *  the page is open. */
export function useClientValue<T>(
  read: () => T,
  serverValue: T,
  subscribe: (onChange: () => void) => () => void = noSubscribe,
): T {
  return useSyncExternalStore(subscribe, read, () => serverValue);
}
