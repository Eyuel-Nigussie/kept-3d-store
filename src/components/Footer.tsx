import { BRAND } from "../data/products";

export default function Footer() {
  return (
    <footer className="foot">
      <div className="foot__cta" data-reveal>
        <p className="eyebrow eyebrow--light">Made by Eyuel Nigussie</p>
        <p className="foot__big">
          Want your products to <em>pop</em> like this?
        </p>
        <a
          className="btn btn--sun"
          href="mailto:eyuelnigussie@gmail.com?subject=A%203D%20store%20like%20Kept"
        >
          eyuelnigussie@gmail.com
        </a>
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
