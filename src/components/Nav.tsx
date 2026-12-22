import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BRAND } from "../data/products";
import { useBag } from "../bag";

export default function Nav() {
  const { items } = useBag();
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
        <a href="mailto:eyuelnigussie@gmail.com?subject=A%203D%20store%20like%20Kept">
          Contact
        </a>
      </nav>
      <span className="nav__bag" aria-live="polite">
        Bag{" "}
        <span
          key={items.length}
          className={`nav__count ${items.length ? "is-bump" : ""}`}
        >
          {items.length}
        </span>
      </span>
    </header>
  );
}
