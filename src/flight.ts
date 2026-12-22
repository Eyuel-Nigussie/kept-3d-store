/** A product on its way from a card to its page.
 *
 *  launch() is called on the click itself. It puts a copy of the card's picture on the page right away, fixed
 *  exactly over the card's picture, so the product never blinks while the route changes. The product page then
 *  picks that picture up with land(), flies it to its stage and hands over to the 3D model. */
export type Flight = { id: string; rect: DOMRect; src: string; variant?: string; at: number; el: HTMLImageElement };

let pending: Flight | null = null;

/** The picture actually shown inside `rect` (a card's picture lifts a little on hover, so measure the real one). */
function shownRect(rect: DOMRect, src: string): DOMRect {
  const file = src.split("?")[0];
  for (const img of Array.from(document.querySelectorAll<HTMLImageElement>("img"))) {
    if (!img.currentSrc.endsWith(file) && !img.src.endsWith(file)) continue;
    if (img.style.opacity === "0") continue; // a card picture hidden while its 3D product is out
    const r = img.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    if (cx > rect.left && cx < rect.right && cy > rect.top && cy < rect.bottom && r.width > 0) return r;
  }
  return rect;
}

/** The card the product came from stays a moment where it was, without its product, and melts away, so the page
 *  change doesn't read as a hard cut at the spot you're looking at. */
function ghost(rect: DOMRect) {
  const at = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
  const card = at?.closest<HTMLElement>(".pcard, .mini");
  if (!card) return;
  // Its own layout box (without its transform: the clone gets the same classes, so the same lean or tilt). The
  // bounding box of a leaning card is not centred on its layout box, so it can't be used for this.
  const w = card.offsetWidth;
  const h = card.offsetHeight;
  let x = 0;
  let y = 0;
  for (let e: HTMLElement | null = card; e; e = e.offsetParent as HTMLElement | null) {
    x += e.offsetLeft;
    y += e.offsetTop;
  }
  const r = { left: x - window.scrollX, top: y - window.scrollY, width: w, height: h };
  const g = card.cloneNode(true) as HTMLElement;
  g.querySelectorAll("img, canvas").forEach((x) => ((x as HTMLElement).style.visibility = "hidden"));
  g.removeAttribute("id");
  g.setAttribute("aria-hidden", "true");
  g.classList.add("flight-ghost");
  Object.assign(g.style, {
    position: "fixed",
    left: `${r.left}px`,
    top: `${r.top}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
    margin: "0",
    zIndex: "49",
    pointerEvents: "none",
    transition: "none",
  });
  document.body.appendChild(g);
  g.animate(
    [
      // Individual translate/scale, so the card's own tilt (its transform) is kept.
      { opacity: 1, translate: "0 0", scale: "1" },
      { opacity: 0, translate: "0 10px", scale: "0.965" },
    ],
    { duration: 420, easing: "cubic-bezier(0.3, 0, 0.3, 1)", fill: "forwards" },
  ).onfinish = () => g.remove();
}

export const launch = (f: { id: string; rect: DOMRect; src: string; variant?: string }) => {
  if (pending && !pending.el.dataset.claimed) pending.el.remove();
  const rect = shownRect(f.rect, f.src);
  // The picture is square; fit a square into the measured box the way object-fit: contain does.
  const side = Math.min(rect.width, rect.height);
  const box = new DOMRect(rect.left + (rect.width - side) / 2, rect.top + (rect.height - side) / 2, side, side);
  const el = document.createElement("img");
  el.className = "flyer";
  el.alt = "";
  el.setAttribute("aria-hidden", "true");
  el.decoding = "sync";
  el.src = f.src;
  Object.assign(el.style, {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${side}px`,
    height: `${side}px`,
  });
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) ghost(rect);
  document.body.appendChild(el);
  const flight: Flight = { ...f, rect: box, at: performance.now(), el };
  pending = flight;
  // Nobody picked it up (the page didn't change, or motion is reduced): take it away quietly.
  window.setTimeout(() => {
    if (!el.dataset.claimed) {
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: "forwards" }).onfinish = () => el.remove();
      if (pending === flight) pending = null;
    }
  }, 1500);
};

/** Picks up the flight for this product, if one was just launched. Asking twice gives the same flight (React's
 *  development mode runs page setup twice), but it only counts for a moment after the click. */
export const land = (id: string): Flight | null => {
  const f = pending;
  return f && f.id === id && f.el.isConnected && performance.now() - f.at < 1500 ? f : null;
};

/** Done with a flight: forget it, so a later visit to the same page arrives normally. */
export const finish = (f: Flight) => {
  if (pending === f) pending = null;
  f.el.remove();
};

/* Motion helpers for the flight path. */

/** A CSS-style cubic-bezier easing, solved for x. */
export function bezierEase(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const dsx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const d = dsx(t);
      if (Math.abs(d) < 1e-6) break;
      t -= (sx(t) - x) / d;
    }
    t = Math.min(1, Math.max(0, t));
    // A few bisection steps in case Newton wandered.
    let lo = 0, hi = 1;
    for (let i = 0; i < 20 && Math.abs(sx(t) - x) > 1e-5; i++) {
      if (sx(t) < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return sy(t);
  };
}

/** Point on a cubic bezier. */
export const cubic = (a: number, b: number, c: number, d: number, t: number) => {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};
