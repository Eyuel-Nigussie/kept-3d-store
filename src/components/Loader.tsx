import { useEffect, useState } from "react";
import { useProgress } from "@react-three/drei";
import { BRAND } from "../data/products";
import { markReady, useReady } from "../ready";

const MIN_MS = 700; // never just flash by
const MAX_MS = 15000; // never trap anyone: a slow network still gets the site

/** The opening screen: stays until the 3D is loaded and prepared, then lifts away. */
export default function Loader() {
  const ready = useReady();
  const { progress } = useProgress(); // 0-100, every model and texture loaded through three's loaders
  const [shown, setShown] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [start] = useState(() => performance.now());

  useEffect(() => {
    const t = window.setTimeout(markReady, MAX_MS);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const wait = Math.max(0, MIN_MS - (performance.now() - start));
    const a = window.setTimeout(() => setLeaving(true), wait);
    const b = window.setTimeout(() => setShown(false), wait + 750);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [ready, start]);

  // No scrolling the page behind the opening screen.
  useEffect(() => {
    if (!shown) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
    };
  }, [shown]);

  if (!shown) return null;
  // Loading files is most of the wait; preparing them for the screen is the last stretch.
  const pct = ready ? 100 : Math.min(92, Math.round(progress * 0.9));
  return (
    <div className={`loader ${leaving ? "is-leaving" : ""}`} role="status" aria-live="polite" aria-label={`Loading ${BRAND}`}>
      <div className="loader__inner">
        <p className="loader__brand">
          {BRAND}
          <span className="loader__dot" aria-hidden="true" />
        </p>
        <div className="loader__bar" aria-hidden="true">
          <span style={{ transform: `scaleX(${pct / 100})` }} />
        </div>
        <p className="loader__note">{ready ? "Ready" : "Setting out the objects…"}</p>
      </div>
    </div>
  );
}
