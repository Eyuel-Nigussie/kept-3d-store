import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { money, PRODUCTS, type Product } from "../data/products";
import { launch } from "../flight";
import { hidePop, popRect } from "./CardPop";

/** Card pictures, made by /thumb/<id>: "real" is the clear photoreal render the cards show (it matches the
 *  3D model exactly, so popping out is seamless); "print" is the older illustrated version. */
export const thumbUrl = (
  p: Product,
  variant?: string,
  kind: "print" | "real" = "print",
) =>
  `/thumbs/${p.id}${variant && p.variants && variant !== p.variants[0].id ? "--" + variant.toLowerCase().replace(/\s+/g, "-") : ""}${kind === "print" ? "" : "--real"}.webp`;

/** A product card. Its picture is a print; "Pop it out" (or a click on the picture) makes the product jump out
 *  and stand on the card in 3D while the card leans back like a little stage. */
export default function ProductCard({
  product,
  variant,
  popped,
  raised,
  onVariant,
  onPop,
  onPutBack,
  className = "",
  style,
}: {
  product: Product;
  variant?: string;
  /** This card's product is out of its card right now. */
  popped?: boolean;
  /** Its product is out or on its way back: keep this card in front of its neighbours. */
  raised?: boolean;
  onVariant?: (v: string) => void;
  onPop: (card: HTMLElement) => void;
  onPutBack: () => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const card = useRef<HTMLElement>(null);
  // Changing colour on a flat card: the old picture fades out over the new one instead of snapping.
  const src = thumbUrl(product, variant, "real");
  const [prev, setPrev] = useState<{ src: string; key: number } | null>(null);
  const last = useRef(src);
  useEffect(() => {
    if (last.current === src) return;
    const old = last.current;
    last.current = src;
    if (popped || raised) return; // out of the card: the 3D product changes colour itself
    setPrev({ src: old, key: Date.now() });
    const t = window.setTimeout(() => setPrev(null), 520);
    return () => clearTimeout(t);
  }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
  const number = PRODUCTS.indexOf(product) + 1;
  const toggle = () =>
    popped ? onPutBack() : card.current && onPop(card.current);
  const colour = product.variants?.find((v) => v.id === variant)?.label;
  // The card tilts toward the cursor with a soft sheen, like a real card in the hand (mouse only, never while its
  // product is out). The pointer only sets a target; one rAF loop eases the card toward it, so the motion stays
  // smooth however jumpy the mouse events are. While it runs, the card's CSS transform transition is off
  // (.is-tilting) so the two never fight; state changes (the lean back when popped) use the CSS transition.
  const t = useRef({
    x: 0,
    y: 0,
    tx: 0,
    ty: 0,
    sx: 0.5,
    sy: 0.2,
    tsx: 0.5,
    tsy: 0.2,
    raf: 0,
    last: 0,
    on: false,
  });
  const frozen = popped || raised;
  const frozenNow = useRef(frozen);
  frozenNow.current = frozen;
  const loop = (now: number) => {
    const el = card.current;
    const s = t.current;
    if (!el) return;
    const dt = Math.min(0.05, s.last ? (now - s.last) / 1000 : 1 / 60);
    s.last = now;
    const k = 1 - Math.exp(-dt * 10);
    s.x += (s.tx - s.x) * k;
    s.y += (s.ty - s.y) * k;
    s.sx += (s.tsx - s.sx) * k;
    s.sy += (s.tsy - s.sy) * k;
    el.style.setProperty("--rx", `${s.x.toFixed(3)}deg`);
    el.style.setProperty("--ry", `${s.y.toFixed(3)}deg`);
    el.style.setProperty("--sx", s.sx.toFixed(4));
    el.style.setProperty("--sy", s.sy.toFixed(4));
    if (!s.on && Math.abs(s.x) < 0.02 && Math.abs(s.y) < 0.02) {
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
      el.classList.remove("is-tilting");
      s.x = s.y = 0;
      s.raf = 0;
      s.last = 0;
      return;
    }
    s.raf = requestAnimationFrame(loop);
  };
  const tilt = (e: React.PointerEvent<HTMLElement>) => {
    const el = card.current;
    if (!el || frozenNow.current || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    const s = t.current;
    s.on = true;
    s.tx = (0.5 - y) * 7;
    s.ty = (x - 0.5) * 9;
    s.tsx = x;
    s.tsy = y;
    if (!s.raf) {
      el.classList.add("is-tilting");
      s.raf = requestAnimationFrame(loop);
    }
  };
  const untilt = () => {
    const s = t.current;
    s.on = false;
    s.tx = s.ty = 0;
  };
  // Popping out (or the product on its way back): stop tilting at once and hand the motion to the CSS transition,
  // which eases from wherever the tilt was to the lean (same transform functions, so it interpolates cleanly).
  useEffect(() => {
    if (!frozen) return;
    const el = card.current;
    const s = t.current;
    cancelAnimationFrame(s.raf);
    s.raf = 0;
    s.last = 0;
    s.on = false;
    s.x = s.y = s.tx = s.ty = 0;
    if (el) {
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
      el.classList.remove("is-tilting");
    }
  }, [frozen]);
  useEffect(() => () => cancelAnimationFrame(t.current.raf), []);
  return (
    <article
      ref={card}
      className={`pcard ${popped ? "is-popped" : ""} ${raised ? "is-out" : ""} ${className}`}
      style={{ "--card": product.tint, ...style } as React.CSSProperties}
      /* No tilt toward the cursor: the product only moves when it is dragged. */
      onPointerLeave={untilt}
      onClick={(e) => {
        // A click anywhere on the card that isn't a button, colour or link pops the product out or puts it back.
        // A press that grabbed the product itself (to turn it) doesn't count.
        const el = card.current;
        if ((e.target as HTMLElement).closest(".pcard__actions, .dots, a"))
          return;
        if (el?.dataset.grabbed) {
          delete el.dataset.grabbed;
          return;
        }
        toggle();
      }}
    >
      <span className="pcard__sheen" aria-hidden="true">
        <span />
      </span>
      <div className="pcard__top">
        <span className="pcard__kind">{product.kind}</span>
        <span className="pcard__no">{String(number).padStart(2, "0")}</span>
      </div>
      <button
        type="button"
        className="pcard__img pcard__open"
        aria-label={
          popped
            ? `${product.name} in 3D: drag to turn it`
            : `Pop ${product.name} out in 3D`
        }
      >
        <span className="pcard__stage" aria-hidden="true" />
        <span className="pcard__shadow" aria-hidden="true" />
        <img src={src} alt="" draggable={false} />
        {prev && <img key={prev.key} className="pcard__prev" src={prev.src} alt="" aria-hidden="true" draggable={false} />}
        <span className="pcard__tag" aria-hidden="true">
          {popped ? "Drag to turn" : "Tap to pop out"}
        </span>
      </button>
      <div className="pcard__foot">
        <h3 className="pcard__name">{product.name}</h3>
        <div className="pcard__meta">
          <p className="pcard__price">
            {money(product.price)}
            {colour && <span> · {colour}</span>}
          </p>
          {product.variants && onVariant && (
            <div
              className="dots"
              role="radiogroup"
              aria-label={`${product.name} colour`}
            >
              {product.variants.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={variant === v.id}
                  aria-label={v.label}
                  className="dot"
                  style={{ background: v.swatch }}
                  onClick={() => onVariant(v.id)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="pcard__actions">
        <button
          type="button"
          className={`btn btn--sm ${popped ? "btn--ghost" : "btn--ink"}`}
          onClick={toggle}
        >
          {popped ? "Put it back" : "Pop it out"}
        </button>
        <Link
          to={`/product/${product.id}`}
          className="btn btn--sm btn--ghost"
          onClick={() => {
            const el = card.current;
            const img = el?.querySelector(".pcard__img");
            // Popped: fly from where the 3D product stands now, and hide the 3D in the same frame.
            const out = el ? popRect(el) : null;
            if (img || out)
              launch({
                id: product.id,
                rect: out ?? img!.getBoundingClientRect(),
                src: thumbUrl(product, variant, "real"),
                variant,
              });
            if (el && out) hidePop(el);
          }}
        >
          View details
        </Link>
      </div>
    </article>
  );
}
