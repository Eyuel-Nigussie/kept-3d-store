import { createContext, useContext, useState, type ReactNode } from "react";

type Item = { id: string; variant?: string };
const BagCtx = createContext<{ items: Item[]; add: (i: Item) => void }>({ items: [], add: () => {} });

/** A demo bag: it counts what you add, and nothing is sent or stored. */
export function BagProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  return <BagCtx.Provider value={{ items, add: (i) => setItems((xs) => [...xs, i]) }}>{children}</BagCtx.Provider>;
}
export const useBag = () => useContext(BagCtx);
