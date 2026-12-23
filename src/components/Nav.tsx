import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BRAND } from "../data/products";
import { useBag } from "../bag";
import BagDrawer from "./BagDrawer";

export default function Nav() {
  const { items, setOpen } = useBag();
  // A hairline and soft shadow under the bar once the page scrolls under it (state changes only at the threshold).
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className={`nav ${scrolled ? "is-scrolled" : ""}`}>
      <Link to="/" className="nav__brand" aria-label={`${BRAND}, home`}>
        {BRAND}
        <span className="nav__dot" aria-hidden="true" />
      </Link>
      <nav className="nav__links" aria-label="Main">
        <Link to="/#shop">Shop</Link>
        <Link to="/#how">How it works</Link>
      </nav>
      <button id="bag-button" type="button" className="nav__bag" onClick={() => setOpen(true)} aria-label={`Bag, ${items.length} ${items.length === 1 ? "item" : "items"}`}>
        Bag{" "}
        <span key={items.length} className={`nav__count ${items.length ? "is-bump" : ""}`} aria-hidden="true">
          {items.length}
        </span>
      </button>
      <BagDrawer />
    </header>
  );
}
