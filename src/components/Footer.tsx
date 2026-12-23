import { useState } from "react";
import { BRAND } from "../data/products";

const EMAIL = "eyuelnigussie@gmail.com";

export default function Footer() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(EMAIL);
    } catch {
      // Older browsers: select the address so it can be copied by hand.
      const r = document.createRange();
      const el = document.getElementById("foot-email");
      if (el) {
        r.selectNodeContents(el);
        window.getSelection()?.removeAllRanges();
        window.getSelection()?.addRange(r);
      }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };
  return (
    <footer className="foot" id="contact">
      <div className="foot__cta" data-reveal>
        <p className="eyebrow eyebrow--light">Made by Eyuel Nigussie</p>
        <p className="foot__big">
          Want your products to <em>pop</em> like this?
        </p>
        <div className="foot__mail">
          <span className="foot__label">Email me</span>
          <span id="foot-email" className="foot__email">{EMAIL}</span>
          <button type="button" className="btn btn--sun btn--sm" onClick={copy} aria-live="polite">
            {copied ? "Copied ✓" : "Copy email"}
          </button>
        </div>
      </div>
      <div className="foot__base">
        <p className="foot__brand">{BRAND}</p>
        <p className="foot__note">
          A concept store and portfolio piece. Products, prices and the brand
          are fictional; nothing is sold. 3D models from the Khronos glTF Sample
          Assets: shoe © 2021 Shopify; watch and sunglasses by Eric Chadwick, ©
          Darmstadt Graphics Group; lamp by Eric Chadwick, © Wayfair (all CC BY
          4.0); camera CC0. Logos on the original models were replaced.
        </p>
      </div>
    </footer>
  );
}
