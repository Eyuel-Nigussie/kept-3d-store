import { isReady, useReady } from "../ready";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useGLTF } from "@react-three/drei";
import Nav from "../components/Nav";
import ProductCard, { thumbUrl } from "../components/ProductCard";
import CardPop, { type PopState } from "../components/CardPop";
import Footer from "../components/Footer";
import { PRODUCTS, type Product } from "../data/products";

type Pop = PopState & { slot: string };
type Shelf = "All" | Product["shelf"];
const SHELVES: Shelf[] = ["All", "Wear", "Home", "Collect"];

export default function Catalogue() {
  const [variants, setVariants] = useState<Record<string, string | undefined>>(
    () => Object.fromEntries(PRODUCTS.map((p) => [p.id, p.variants?.[0].id])),
  );
  const [pop, setPop] = useState<Pop | null>(null);
  const [hero, setHeroNow] = useState(0);
  // The hero's previous product, whose card is laid over the new one and faded out (a cross-fade, no empty frame).
  const [heroOut, setHeroOut] = useState<number | null>(null);
  const [shelf, setShelf] = useState<Shelf>("All");
  const next = useRef<{
    product: Product;
    card: HTMLElement;
    slot: string;
  } | null>(null);
  const pendingHero = useRef<number | null>(null);
  const touched = useRef(false);
  const heroCard = useRef<HTMLDivElement>(null);
  const { hash } = useLocation();

  useEffect(() => {
    if (hash)
      document
        .getElementById(hash.slice(1))
        ?.scrollIntoView({ behavior: "smooth" });
  }, [hash]);

  // Warm up: fetch the models and every colour's card picture in the background once the page is idle.
  useEffect(() => {
    const id = window.setTimeout(() => {
      PRODUCTS.forEach((p) => {
        useGLTF.preload(p.model);
        p.variants?.forEach(
          (v) => (new Image().src = thumbUrl(p, v.id, "real")),
        );
      });
    }, 900);
    return () => clearTimeout(id);
  }, []);

  const heroNow = useRef(0);
  heroNow.current = hero;
  const setHero = (i: number) => {
    if (i === heroNow.current) return;
    setHeroOut(heroNow.current);
    heroNow.current = i;
    setHeroNow(i);
  };

  const heroEl = () =>
    heroCard.current?.querySelector<HTMLElement>(".pcard") ?? null;

  const setVariant = (id: string, v: string) => {
    setVariants((s) => ({ ...s, [id]: v }));
    setPop((o) => (o && o.product.id === id ? { ...o, variant: v } : o));
  };
  const putBack = () => setPop((o) => (o ? { ...o, closing: true } : o));
  const open = (product: Product, card: HTMLElement, slot: string) => {
    if (pop) {
      // One at a time: the open one goes back into its card first.
      next.current = { product, card, slot };
      if (!pop.closing) putBack();
      return;
    }
    setPop({
      product,
      card,
      slot,
      variant: variants[product.id],
      closing: false,
    });
  };
  const onClosed = () => {
    const n = next.current;
    next.current = null;
    if (pendingHero.current !== null) {
      const i = pendingHero.current;
      pendingHero.current = null;
      setPop(null);
      setHero(i);
      // The hero card now shows the new product: pop it out once the new card has settled in.
      window.setTimeout(() => {
        const el = heroEl();
        if (el && heroNow.current === i)
          setPop(
            (o) =>
              o ?? {
                product: PRODUCTS[i],
                card: el,
                slot: "hero",
                variant: variants[PRODUCTS[i].id],
                closing: false,
              },
          );
      }, 950);
      return;
    }
    setPop(
      n ? { ...n, variant: variants[n.product.id], closing: false } : null,
    );
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && putBack();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The hero card shows what the shop does by itself: shortly after the opening screen lifts, its product jumps out.
  // On a phone the card starts below the fold, so it jumps out the first time it scrolls into view instead.
  const ready = useReady();
  useEffect(() => {
    if (!ready) return;
    let io: IntersectionObserver | null = null;
    const popHero = () => {
      const el = heroEl();
      if (touched.current || !el) return;
      setPop(
        (o) =>
          o ?? {
            product: PRODUCTS[heroNow.current],
            card: el,
            slot: "hero",
            variant: variants[PRODUCTS[heroNow.current].id],
            closing: false,
          },
      );
    };
    const id = window.setTimeout(() => {
      const el = heroEl();
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.bottom <= window.innerHeight + 40) return popHero();
      io = new IntersectionObserver(
        ([e]) => {
          if (e.intersectionRatio >= 0.8) {
            io?.disconnect();
            window.setTimeout(popHero, 250);
          }
        },
        { threshold: [0.8] },
      );
      io.observe(el);
    }, 1300);
    return () => {
      clearTimeout(id);
      io?.disconnect();
    };
  }, [ready]);

  const popNow = useRef<Pop | null>(null);
  popNow.current = pop;
  // When the hero's current product came out: each one gets a full moment on show before the next.
  const heroOutAt = useRef(0);
  useEffect(() => {
    if (pop && pop.slot === "hero" && !pop.closing) heroOutAt.current = performance.now();
  }, [pop?.slot, pop?.product, pop?.closing]); // eslint-disable-line react-hooks/exhaustive-deps
  const pickHero = (i: number, auto = false) => {
    if (!auto) touched.current = true;
    if (i === heroNow.current) return;
    const cur = popNow.current;
    if (cur) {
      pendingHero.current = i;
      next.current = null;
      if (!cur.closing) putBack();
      return;
    }
    setHero(i);
  };

  // Until you take over, the hero shows the next product every few seconds (only while you can see it).
  // The clock starts when the opening screen lifts, so the first product gets its full turn.
  useEffect(() => {
    if (!ready) return;
    const id = window.setInterval(() => {
      const el = heroEl();
      if (touched.current || !el || document.hidden || !isReady()) return;
      // Only rotate from a product that is out and has had its moment (about 6s standing on the card).
      const cur = popNow.current;
      if (!cur || cur.slot !== "hero" || cur.closing || performance.now() - heroOutAt.current < 7500) return;
      const r = el.getBoundingClientRect();
      if (r.bottom > window.innerHeight + 40 || r.top < 0) return;
      pickHero((heroNow.current + 1) % PRODUCTS.length, true);
    }, 500);
    return () => clearInterval(id);
  }, [ready]);

  const slotProps = (p: Product, slot: string) => ({
    product: p,
    variant: variants[p.id],
    popped: !!pop && !pop.closing && pop.slot === slot,
    raised: !!pop && pop.slot === slot,
    onPop: (card: HTMLElement) => {
      touched.current = true;
      open(p, card, slot);
    },
    onPutBack: () => {
      touched.current = true;
      putBack();
    },
    onVariant: (v: string) => setVariant(p.id, v),
  });

  const hp = PRODUCTS[hero];
  const shown = PRODUCTS.filter((p) => shelf === "All" || p.shelf === shelf);

  return (
    <>
      <Nav />
      <main>
        <section
          className="hero"
          style={{ "--card": hp.tint } as React.CSSProperties}
        >
          <div className="hero__washes" aria-hidden="true">
            {PRODUCTS.map((p) => (
              <span
                key={p.id}
                className={`hero__wash ${p === hp ? "is-on" : ""}`}
                style={{ "--card": p.tint } as React.CSSProperties}
              />
            ))}
          </div>
          <div className="hero__copy">
            <p className="eyebrow">A small shop of well-made things</p>
            <h1 className="hero__title">
              Things you’ll want to <em>pick&nbsp;up.</em>
            </h1>
            <p className="hero__lede">
              Every product sits on its own card. Pop it out and it jumps off
              the page in 3D: turn it, try its colours, look closer, then see it
              in your room.
            </p>
            <div className="hero__ctas">
              <a href="#shop" className="btn btn--ink">
                Shop the collection
              </a>
              <a href="#how" className="btn btn--ghost">
                How it works
              </a>
            </div>
          </div>

          <div className="hero__show">
            <div className="hero__sun" aria-hidden="true">
              {PRODUCTS.map((p) => (
                <span
                  key={p.id}
                  className={p === hp ? "is-on" : ""}
                  style={{ "--card": p.tint } as React.CSSProperties}
                />
              ))}
            </div>
            <div className="hero__words" aria-hidden="true">
              {PRODUCTS.map((p) => (
                <p
                  key={p.id}
                  className={`hero__word ${p === hp ? "is-on" : ""}`}
                  style={{ "--card": p.tint } as React.CSSProperties}
                >
                  {p.name.split(" ")[0]}
                </p>
              ))}
            </div>
            <div className="hero__deck">
              <div ref={heroCard} key={hp.id} className="hero__card is-in">
                <ProductCard
                  {...slotProps(hp, "hero")}
                  className="pcard--hero"
                />
              </div>
              {heroOut !== null && heroOut !== hero && (
                <div
                  key={`out-${PRODUCTS[heroOut].id}`}
                  className="hero__card hero__card--out"
                  aria-hidden="true"
                  {...({ inert: "" } as Record<string, string>)}
                  onAnimationEnd={(e) =>
                    e.target === e.currentTarget && setHeroOut(null)
                  }
                >
                  <ProductCard
                    product={PRODUCTS[heroOut]}
                    variant={variants[PRODUCTS[heroOut].id]}
                    className="pcard--hero"
                    onPop={() => {}}
                    onPutBack={() => {}}
                  />
                </div>
              )}
            </div>
            <div
              className="hero__tabs"
              role="tablist"
              aria-label="Choose a product"
            >
              {PRODUCTS.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={i === hero}
                  className="hero__tab"
                  style={{ "--card": p.tint } as React.CSSProperties}
                  onClick={() => pickHero(i)}
                  title={p.name}
                  aria-label={p.name}
                >
                  <img src={thumbUrl(p, undefined, "real")} alt="" />
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <div className="band" aria-hidden="true">
          <div className="band__track">
            {[0, 1].map((r) => (
              <span key={r}>
                {[
                  "Pop it out",
                  "Turn it over",
                  "Try every colour",
                  "Look closer",
                  "See it in your room",
                  "Made to keep",
                ].map((w) => (
                  <span key={w} className="band__item">
                    {w}
                    <i>✦</i>
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>

        <section id="shop" className="shop" aria-label="The collection">
          <div className="shop__head" data-reveal>
            <div>
              <p className="eyebrow">The collection</p>
              <h2 className="section__title">
                Five objects, <em>one card each.</em>
              </h2>
            </div>
            <div className="chips" role="tablist" aria-label="Filter">
              {SHELVES.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={shelf === s}
                  className="chip"
                  onClick={() => setShelf(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="grid" data-reveal>
            {shown.map((p, i) => (
              <ProductCard
                key={p.id}
                {...slotProps(p, `grid-${p.id}`)}
                style={{ "--i": i } as React.CSSProperties}
              />
            ))}
            <a
              className="pitch"
              style={{ "--i": shown.length } as React.CSSProperties}
              href="#contact"
              onClick={(e) => {
                // Stays on the page: down to the email in the footer.
                e.preventDefault();
                document.getElementById("contact")?.scrollIntoView({ behavior: "smooth" });
              }}
            >
              <span className="eyebrow eyebrow--light">Your product here</span>
              <span className="pitch__big">
                Make <em>your</em> products jump off the page.
              </span>
              <span className="pitch__go">Get in touch →</span>
            </a>
          </div>
        </section>

        <section id="how" className="how">
          <div className="how__head" data-reveal>
            <p className="eyebrow">How it works</p>
            <h2 className="section__title">
              From card <em>to your room.</em>
            </h2>
          </div>
          <ol
            className="how__steps"
            data-reveal
            style={{ "--d": "0.12s" } as React.CSSProperties}
          >
            <li style={{ "--c": "#f3cba5" } as React.CSSProperties}>
              <span className="how__n">1</span>
              <h3>Pick a card</h3>
              <p>
                Each product waits on its own card, like a page from a
                catalogue. Try its colours right there.
              </p>
            </li>
            <li style={{ "--c": "#cfd8bc" } as React.CSSProperties}>
              <span className="how__n">2</span>
              <h3>Pop it out</h3>
              <p>
                The picture jumps up and stands on the card as the real thing,
                in 3D. Drag to turn it all the way round.
              </p>
            </li>
            <li style={{ "--c": "#edbbae" } as React.CSSProperties}>
              <span className="how__n">3</span>
              <h3>Look closer, then place it</h3>
              <p>
                Open the details to zoom into what makes it good, and on a
                phone, set it on your own table at true size.
              </p>
            </li>
          </ol>
        </section>
      </main>
      <Footer />
      {pop && <CardPop pop={pop} onClosed={onClosed} />}
    </>
  );
}
