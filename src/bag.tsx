import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Item = { id: string; variant?: string };
type Line = Item & { qty: number };

type Bag = {
  /** One entry per thing added (kept for the count). */
  items: Item[];
  /** The same, grouped by product and colour. */
  lines: Line[];
  add: (i: Item) => void;
  setQty: (i: Item, qty: number) => void;
  open: boolean;
  setOpen: (v: boolean) => void;
};

const BagCtx = createContext<Bag>({ items: [], lines: [], add: () => {}, setQty: () => {}, open: false, setOpen: () => {} });
const same = (a: Item, b: Item) => a.id === b.id && (a.variant ?? "") === (b.variant ?? "");

/** A demo bag: it holds what you add while you browse. Nothing is sent anywhere. */
export function BagProvider({ children }: { children: ReactNode }) {
  // Kept for this browser tab (a refresh doesn't empty it); nothing leaves the browser.
  const [lines, setLines] = useState<Line[]>(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem("sundry-bag") || "[]");
      return Array.isArray(v) ? v.filter((l) => l && typeof l.id === "string" && l.qty > 0) : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem("sundry-bag", JSON.stringify(lines));
    } catch {
      /* private mode or storage off: the bag still works for this page */
    }
  }, [lines]);
  const [open, setOpen] = useState(false);
  const add = useCallback(
    (i: Item) =>
      setLines((ls) => {
        const at = ls.findIndex((l) => same(l, i));
        if (at < 0) return [...ls, { ...i, qty: 1 }];
        return ls.map((l, k) => (k === at ? { ...l, qty: l.qty + 1 } : l));
      }),
    [],
  );
  const setQty = useCallback(
    (i: Item, qty: number) => setLines((ls) => (qty <= 0 ? ls.filter((l) => !same(l, i)) : ls.map((l) => (same(l, i) ? { ...l, qty } : l)))),
    [],
  );
  const items = useMemo(() => lines.flatMap((l) => Array.from({ length: l.qty }, () => ({ id: l.id, variant: l.variant }))), [lines]);
  return <BagCtx.Provider value={{ items, lines, add, setQty, open, setOpen }}>{children}</BagCtx.Provider>;
}
export const useBag = () => useContext(BagCtx);

/**
 * The product flies from where it is (the 3D stage, a card) into the bag in the nav, in an arc, shrinking as it goes;
 * the bag gives a little bounce when it lands. Resolves when it has landed.
 */
export function flyToBag(src: string, from: DOMRect): Promise<void> {
  const bag = document.getElementById("bag-button");
  if (!bag || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();
  const to = bag.getBoundingClientRect();
  const size = Math.min(from.width, from.height, 260);
  const img = document.createElement("img");
  img.src = src;
  img.alt = "";
  img.className = "bagfly";
  img.style.width = img.style.height = `${size}px`;
  img.style.left = `${from.left + from.width / 2 - size / 2}px`;
  img.style.top = `${from.top + from.height / 2 - size / 2}px`;
  document.body.appendChild(img);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const end = 34 / size;
  // An arc: up and over, then down into the bag.
  const lift = Math.min(160, Math.abs(dy) * 0.35 + 60);
  const frames: Keyframe[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; // ease in-out along the path
    const x = dx * e;
    const y = dy * e - lift * Math.sin(Math.PI * e);
    const s = 1 + (end - 1) * Math.pow(e, 0.8);
    frames.push({ transform: `translate(${x}px, ${y}px) scale(${s}) rotate(${-12 * Math.sin(Math.PI * e)}deg)`, opacity: t > 0.92 ? (1 - t) / 0.08 : 1 });
  }
  return new Promise((resolve) => {
    const a = img.animate(frames, { duration: 850, easing: "linear", fill: "forwards" });
    a.onfinish = () => {
      img.remove();
      bag.animate([{ transform: "scale(1)" }, { transform: "scale(1.14)" }, { transform: "scale(0.96)" }, { transform: "scale(1)" }], { duration: 420, easing: "ease-out" });
      resolve();
    };
  });
}
