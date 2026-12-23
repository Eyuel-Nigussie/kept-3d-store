import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { money, productById } from "../data/products";
import { useBag } from "../bag";
import { thumbUrl } from "./ProductCard";

/** The bag, sliding in from the right: what's in it, how many, the total. A demo: there is no checkout. */
export default function BagDrawer() {
  const { lines, setQty, open, setOpen } = useBag();
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    window.setTimeout(() => panel.current?.focus(), 30);
    return () => {
      window.removeEventListener("keydown", onKey);
      html.style.overflow = prev;
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [open, setOpen]);

  const rows = lines.map((l) => ({ l, p: productById(l.id) })).filter((r) => r.p);
  const total = rows.reduce((s, r) => s + r.p!.price * r.l.qty, 0);
  const count = rows.reduce((s, r) => s + r.l.qty, 0);

  // Drawn straight into the page body, above everything else (the nav, the phone buy bar).
  return createPortal(
    <div className={`bag ${open ? "is-open" : ""}`} aria-hidden={!open} {...(!open ? ({ inert: "" } as Record<string, string>) : {})}>
      <div className="bag__shade" onClick={() => setOpen(false)} />
      <div ref={panel} className="bag__panel" role="dialog" aria-modal="true" aria-label="Your bag" tabIndex={-1}>
        <div className="bag__head">
          <p className="bag__title">
            Your bag <span>{count ? `${count} ${count === 1 ? "item" : "items"}` : ""}</span>
          </p>
          <button type="button" className="bag__close" onClick={() => setOpen(false)} aria-label="Close the bag">
            ×
          </button>
        </div>
        {rows.length === 0 ? (
          <div className="bag__empty">
            <p className="bag__emptyBig">Nothing here yet.</p>
            <p>Pop a product out of its card, try its colours, then add it.</p>
            <Link to="/#shop" className="btn btn--ink" onClick={() => setOpen(false)}>
              Browse the collection
            </Link>
          </div>
        ) : (
          <>
            <ul className="bag__list">
              {rows.map(({ l, p }) => {
                const colour = p!.variants?.find((v) => v.id === l.variant)?.label;
                return (
                  <li key={l.id + (l.variant ?? "")} className="bag__line" style={{ "--card": p!.tint } as React.CSSProperties}>
                    <Link to={`/product/${p!.id}`} className="bag__thumb" onClick={() => setOpen(false)}>
                      <img src={thumbUrl(p!, l.variant, "real")} alt="" />
                    </Link>
                    <div className="bag__info">
                      <p className="bag__name">{p!.name}</p>
                      <p className="bag__meta">
                        {money(p!.price)}
                        {colour ? ` · ${colour}` : ""}
                      </p>
                      <div className="qty" role="group" aria-label={`Quantity of ${p!.name}`}>
                        <button type="button" onClick={() => setQty(l, l.qty - 1)} aria-label="One less">
                          −
                        </button>
                        <span aria-live="polite">{l.qty}</span>
                        <button type="button" onClick={() => setQty(l, l.qty + 1)} aria-label="One more">
                          +
                        </button>
                      </div>
                    </div>
                    <p className="bag__line-total">{money(p!.price * l.qty)}</p>
                  </li>
                );
              })}
            </ul>
            <div className="bag__foot">
              <p className="bag__total">
                <span>Subtotal</span>
                <b>{money(total)}</b>
              </p>
              <button type="button" className="btn btn--clay bag__checkout" disabled>
                Checkout
              </button>
              <p className="bag__note">This is a demo store: nothing is sold, sent or charged.</p>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
