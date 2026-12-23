import { useSyncExternalStore } from "react";

/** The site is "ready" once every product's 3D is loaded and prepared, so the first pop-out starts at once. */
let ready = false;
const subs = new Set<() => void>();

export const isReady = () => ready;
export const markReady = () => {
  if (ready) return;
  ready = true;
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
export const useReady = () => useSyncExternalStore(subscribe, isReady, isReady);
