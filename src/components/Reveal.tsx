import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/** Fades sections up as they scroll into view. Mark an element with data-reveal (and optionally style --d for a delay). */
export default function Reveal() {
  const { pathname } = useLocation();
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        }),
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    const scan = () =>
      document
        .querySelectorAll("[data-reveal]:not(.is-in)")
        .forEach((el) => io.observe(el));
    const id = window.setTimeout(scan, 30);
    // New sections (another page) are picked up on the next frame; many DOM changes in one frame scan once.
    let raf = 0;
    const mo = new MutationObserver(() => {
      if (!raf) raf = requestAnimationFrame(() => ((raf = 0), scan()));
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      clearTimeout(id);
      cancelAnimationFrame(raf);
      mo.disconnect();
      io.disconnect();
    };
  }, [pathname]);
  return null;
}
