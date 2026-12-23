import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Html } from "@react-three/drei";
import { Link, useParams } from "react-router-dom";
import * as THREE from "three";
import Nav from "../components/Nav";
import Footer from "../components/Footer";
import ProductModel from "../three/ProductModel";
import Studio from "../three/Studio";
import { PRODUCTS, money, productById, type Product as P } from "../data/products";
import { thumbUrl } from "../components/ProductCard";
import { flyToBag, useBag } from "../bag";
import { bezierEase, cubic, finish, land, launch, type Flight } from "../flight";
import { VIEW, easeInOutCubic } from "../three/view";
import "../pdp-motion.css";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "model-viewer": React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & Record<string, unknown>;
    }
  }
}

const BASE = 1.6; // product scale on its page (a 1-unit model is 1.6 units, times the product's fit)

/* The stage camera is the card camera, scaled up with the product: same angle, same perspective. So the card
 * picture, blown up to the right size, lines up exactly with the 3D product, and the hand-over can't be seen. */
const GROW = BASE / VIEW.cardScale;
const DIST = VIEW.camera[2] * GROW; // camera distance (in z) from the product's middle
const ELEV = VIEW.camera[1] / VIEW.camera[2]; // camera height per unit of distance
const TAN_CARD = Math.tan(THREE.MathUtils.degToRad(VIEW.fov / 2));
/** How much more of the scene the stage shows than a card picture does (the product sits smaller, with air). */
const FRAME = 1.19;
/** Narrow (portrait) stages see less across, so they show more of the scene to keep the product in frame. */
const portrait = (w: number, h: number) => THREE.MathUtils.clamp(1.1 / (w / h), 1, 1.9);
const stageFov = (w: number, h: number) => THREE.MathUtils.radToDeg(2 * Math.atan(TAN_CARD * FRAME * portrait(w, h)));
/** Size of the card picture that matches the 3D product on a stage of this size. */
const pictureSize = (w: number, h: number) => h / (FRAME * portrait(w, h));

/** Yaw that turns a point (x, z) of the model to face the camera, plus a little 3/4 angle. */
const faceYaw = (x: number, z: number) => Math.atan2(-x, z) + 0.35;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

type Drag = { yaw: number; down: boolean; x: number; moved: boolean };

/** The product on its stage: drag turns it, picking a feature turns that side to you and moves in close.
 *  While `hold` is on, it stands exactly as the card picture shows it (so a flying picture can hand over to it).
 *  `onShown` is called once the model has been drawn on screen. */
function Scene({ product, variant, active, onPick, drag, hold, onShown }: { product: P; variant?: string; active: number; onPick: (i: number) => void; drag: React.MutableRefObject<Drag>; hold: React.MutableRefObject<boolean>; onShown: () => void }) {
  const S = BASE * product.fit;
  const { camera, size } = useThree();
  const model = useRef<THREE.Group>(null);
  const midY = 0.5 * product.height * S;
  const look = useRef(new THREE.Vector3(0, midY, 0));
  const yaw = useRef(product.pose - 0.9);
  const t = useRef(0);
  const pins = useRef<(HTMLButtonElement | null)[]>([]);
  const lastActive = useRef(active);
  const frames = useRef(-1); // frames drawn since the model was ready (-1: not ready yet)
  const shown = useRef(false);
  const first = useRef(true);
  const intro = useRef(-1); // seconds into the entrance swing (arriving without a flight), -1 when not swinging
  const cam = camera as THREE.PerspectiveCamera;
  // A new colour gets a little flourish: one smooth turn and a soft hop as it changes.
  const lastVariant = useRef(variant);
  const twirl = useRef(-1); // 0..1 through the turn, -1 when still
  useEffect(() => {
    if (variant === lastVariant.current) return;
    lastVariant.current = variant;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) twirl.current = 0;
  }, [variant]);

  useFrame((_, dt) => {
    dt = Math.min(dt, 0.05); // a long first frame (shaders compiling) shouldn't make anything jump
    const d = drag.current;
    const held = hold.current;
    if (frames.current >= 0 && !shown.current && ++frames.current >= 3) {
      shown.current = true;
      if (!held) intro.current = 0;
      onShown();
    }
    // Arriving without a flight, the product waits turned away and a little further off, then (as it fades in)
    // swings round to its best side and comes closer, on one smooth ease.
    let away = 0;
    if (!shown.current && !held) away = 1;
    else if (intro.current >= 0) {
      intro.current += dt;
      const e = easeInOutCubic(Math.min(1, intro.current / 1.6));
      away = 1 - e;
      if (e >= 1) intro.current = -1;
    }

    const fov = stageFov(size.width, size.height);
    if (Math.abs(cam.fov - fov) > 1e-3) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }

    // Choosing a feature hands the turn over to it; dragging afterwards starts from there.
    if (active !== lastActive.current) {
      lastActive.current = active;
      if (active >= 0) {
        const h = product.hotspots[active].pos;
        d.yaw = wrap(faceYaw(h[0], h[2]) - product.pose);
      }
    }
    // The gentle idle sway starts from nothing once the product is live, so nothing jumps.
    if (!held && shown.current) t.current += dt;
    const sway = smooth(t.current / 2.2) * 0.18;
    const idle = active < 0 && !d.down ? Math.sin(t.current * 0.5) * sway : 0;
    const targetYaw = product.pose + d.yaw + idle - 0.9 * away;
    const k = held || first.current ? 1 : 1 - Math.exp(-dt * 4);
    yaw.current += wrap(targetYaw - yaw.current) * (held ? 1 : 1 - Math.exp(-dt * 4));
    let extra = 0;
    let hop = 0;
    if (twirl.current >= 0) {
      twirl.current = Math.min(1, twirl.current + dt / 1.1);
      const u = twirl.current;
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      extra = Math.PI * 2 * e;
      hop = Math.sin(Math.PI * Math.min(1, u * 1.15)) * 0.07 * S;
      if (u >= 1) twirl.current = -1;
    }
    if (model.current) {
      model.current.rotation.y = yaw.current + extra;
      model.current.position.y = hop;
    }

    let target = new THREE.Vector3(0, midY, 0);
    let dist = DIST;
    if (active >= 0) {
      const h = product.hotspots[active].pos;
      const local = new THREE.Vector3(h[0] * S, h[1] * S, h[2] * S).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw.current);
      target = target.lerp(local, 0.45);
      dist = DIST * 0.756;
    }
    dist *= 1 + 0.12 * away;
    look.current.lerp(target, k);
    camera.position.lerp(new THREE.Vector3(look.current.x * 0.4, look.current.y + ELEV * dist, look.current.z + dist), k);
    camera.lookAt(look.current);
    first.current = false;

    // Pins on the far side fade, so you only see the ones you can actually look at.
    product.hotspots.forEach((h, i) => {
      const el = pins.current[i];
      if (!el) return;
      const p = new THREE.Vector3(h.pos[0], 0, h.pos[2]).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw.current);
      el.classList.toggle("is-away", p.z < -0.02);
    });
  });

  return (
    <>
      <Studio />
      <group ref={model}>
        <Suspense fallback={null}>
          <ProductModel url={product.model} variant={variant} scale={S} softGlass={product.softGlass} noTransmission onReady={() => (frames.current = Math.max(frames.current, 0))} />
        </Suspense>
        {product.hotspots.map((h, i) => (
          <Html key={h.id} position={[h.pos[0] * S, h.pos[1] * S, h.pos[2] * S]} center zIndexRange={[20, 0]}>
            <button
              ref={(el) => (pins.current[i] = el)}
              type="button"
              className={`pin ${active === i ? "is-on" : ""}`}
              aria-label={h.title}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onPick(active === i ? -1 : i)}
            >
              {i + 1}
            </button>
          </Html>
        ))}
      </group>
      <ContactShadows position={[0, 0.001, 0]} opacity={0.42} scale={4} blur={2.6} far={1.6} resolution={512} color="#2a1d15" />
    </>
  );
}

/** The flight from the card to the stage, sampled from one smooth path so it never kinks: a single curve (lift off
 *  the card, travel, settle down onto the stage) run by one easing, its own easing for the growth, and a small
 *  lean into the direction of travel that fades out as it lands. */
const FLIGHT_MS = 1000;
const travel = bezierEase(0.32, 0, 0.16, 1);
const grow = bezierEase(0.4, 0, 0.2, 1);
function flightKeyframes(from: DOMRect, cx: number, cy: number, size: number): Keyframe[] {
  const x0 = from.left + from.width / 2;
  const y0 = from.top + from.height / 2;
  const s0 = from.width / size;
  const dx = cx - x0;
  const dy = cy - y0;
  const lift = THREE.MathUtils.clamp(Math.abs(dy) * 0.22 + 36, 36, 140); // rise off the card first
  const drop = size * 0.07; // come down onto the stage from just above
  const px = [x0, x0 + dx * 0.08, cx, cx];
  const py = [y0, y0 - lift, cy - drop, cy];
  const N = 48;
  const pts: { x: number; y: number; s: number }[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const p = travel(u);
    const g = grow(u);
    // Grow in proportion (log space), with a slight extra lift toward you in the middle of the flight.
    const s = s0 * Math.pow(1 / s0, g) * (1 + 0.045 * Math.sin(Math.PI * u) ** 2);
    pts.push({ x: cubic(px[0], px[1], px[2], px[3], p), y: cubic(py[0], py[1], py[2], py[3], p), s });
  }
  const span = Math.max(window.innerWidth, 1);
  return pts.map((q, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(N, i + 1)];
    const vx = (b.x - a.x) / span; // screen widths per step
    const lean = THREE.MathUtils.clamp(vx * 60, -5, 5) * (i === 0 || i === N ? 0 : 1);
    return { offset: i / N, transform: `translate3d(${(q.x - cx).toFixed(2)}px, ${(q.y - cy).toFixed(2)}px, 0) scale(${q.s.toFixed(5)}) rotate(${lean.toFixed(3)}deg)` };
  });
}

function RoomViewer({ product, variant }: { product: P; variant?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [load, setLoad] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setLoad(true), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (load) import("@google/model-viewer");
  }, [load]);
  return (
    <div ref={box} className="room__viewer">
      {load ? (
        <model-viewer
          src={product.model}
          alt={`${product.name} in 3D`}
          ar=""
          ar-modes="webxr scene-viewer quick-look"
          ar-scale="fixed"
          camera-controls=""
          auto-rotate=""
          touch-action="pan-y"
          shadow-intensity="1"
          exposure="1"
          {...(variant ? { "variant-name": variant } : {})}
          style={{ width: "100%", height: "100%", background: "transparent" }}
        >
          <button slot="ar-button" className="btn btn--ink room__btn" type="button">
            View in your room
          </button>
        </model-viewer>
      ) : null}
    </div>
  );
}

export default function Product() {
  const { id = "" } = useParams();
  const product = productById(id);
  const [variant, setVariant] = useState<string | undefined>(product?.variants?.[0].id);
  const [active, setActive] = useState(-1);
  const drag = useRef<Drag>({ yaw: 0, down: false, x: 0, moved: false });
  const { add, items } = useBag();
  const [added, setAdded] = useState(false);
  const [toast, setToast] = useState(0);
  const flying = useRef(false);
  // Into the bag: the product flies from its stage up to the bag, which counts it as it lands.
  const addToBag = () => {
    if (!product || flying.current) return;
    flying.current = true;
    const from = stage.current?.getBoundingClientRect();
    const r = from && from.bottom > 0 && from.top < window.innerHeight ? from : new DOMRect(window.innerWidth / 2 - 90, window.innerHeight - 220, 180, 180);
    flyToBag(thumbUrl(product, variant, "real"), r).then(() => {
      add({ id: product.id, variant });
      setAdded(true);
      setToast(Date.now());
      flying.current = false;
    });
  };
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(0), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  const stage = useRef<HTMLDivElement>(null);
  /** How this page was arrived at: flown in from a card, or opened directly. */
  const [flown, setFlown] = useState(false);
  /** The 3D view is still hidden: its model is loading, or the flying picture hasn't handed over yet. */
  const [waiting, setWaiting] = useState(true);
  const hold = useRef(false);
  const shownCb = useRef<() => void>(() => {});
  const onShown = useCallback(() => shownCb.current(), []);

  // Arriving from a card: the product lifts off the card, flies up and settles on this stage, then the 3D takes over.
  useLayoutEffect(() => {
    // Straight to the top, not a smooth scroll (the flight measures where the stage is right away).
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const f0 = land(id);
    if (f0 && still) finish(f0);
    const f: Flight | null = still ? null : f0;
    setVariant(f?.variant ?? product?.variants?.[0].id);
    setAdded(false);
    setActive(-1);
    setFlown(!!f);
    setWaiting(true);
    hold.current = !!f;
    // The model faces exactly like the card picture (arriving without a flight, the stage swings it round to that).
    drag.current = { yaw: 0, down: false, x: 0, moved: false };

    let shown = false;
    let landed = !f;
    let done = false;
    let fade: Animation | null = null;
    let anim: Animation | null = null;
    const timers: number[] = [];
    const handOver = () => {
      if (done || !shown || !landed) return;
      done = true;
      // The 3D (drawn at exactly the picture's pose) fades in under the picture, then the picture fades away.
      setWaiting(false);
      if (!f) return;
      fade = f.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, delay: 200, easing: "cubic-bezier(0.4, 0, 0.6, 1)", fill: "forwards" });
      fade.onfinish = () => {
        finish(f);
        hold.current = false;
      };
    };
    shownCb.current = () => {
      shown = true;
      handOver();
    };

    const st = stage.current;
    if (f && st && product) {
      const el = f.el;
      el.dataset.claimed = "1";
      const run = {};
      (el as unknown as { run: object }).run = run;
      // Measure where the stage sits at rest (its own entrance animation hasn't switched to the calm fade yet).
      st.style.animation = "none";
      const r = st.getBoundingClientRect();
      st.style.animation = "";
      const size = pictureSize(r.width, r.height);
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      el.getAnimations().forEach((a) => a.cancel());
      Object.assign(el.style, { left: `${cx - size / 2}px`, top: `${cy - size / 2}px`, width: `${size}px`, height: `${size}px` });
      anim = el.animate(flightKeyframes(f.rect, cx, cy, size), { duration: FLIGHT_MS, easing: "linear", fill: "both" });
      anim.onfinish = () => {
        landed = true;
        handOver();
      };
      // If the model never shows up, don't leave the picture there forever.
      timers.push(window.setTimeout(() => ((shown = true), handOver()), 12000));
      return () => {
        anim?.cancel();
        fade?.cancel();
        timers.forEach(clearTimeout);
        shownCb.current = () => {};
        // React's development mode runs this setup twice: only take the picture away if nobody picked it up again.
        window.setTimeout(() => {
          if ((el as unknown as { run: object }).run === run) finish(f);
        }, 0);
        hold.current = false;
      };
    }
    return () => {
      timers.forEach(clearTimeout);
      shownCb.current = () => {};
    };
  }, [id, product]);

  if (!product) {
    return (
      <>
        <Nav />
        <main className="missing">
          <h1 className="section__title">Not in the collection</h1>
          <Link to="/" className="btn btn--ink">Back to the shop</Link>
        </main>
      </>
    );
  }

  const others = PRODUCTS.filter((x) => x.id !== product.id);
  const colour = product.variants?.find((v) => v.id === variant)?.label;
  const card = { "--card": product.tint } as React.CSSProperties;

  const onDown = (e: React.PointerEvent) => {
    if (hold.current) return;
    drag.current.down = true;
    drag.current.moved = false;
    drag.current.x = e.clientX;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d.down) return;
    const dx = e.clientX - d.x;
    d.x = e.clientX;
    d.yaw += dx * 0.012;
    if (Math.abs(dx) > 1 && !d.moved) {
      d.moved = true;
      setActive(-1);
    }
  };
  const onUp = () => (drag.current.down = false);

  return (
    <>
      <Nav />
      <main key={product.id} className={`pdp pdp-in ${flown ? "pdp-in--flown" : ""}`} style={card}>
        <section className="pdp__top">
          <div ref={stage} className={`pdp__stage ${waiting ? "is-waiting" : ""}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} aria-label={`${product.name} in 3D. Drag to turn it.`}>
            <Canvas shadows camera={{ fov: 30, position: [0, 1.6, 4.4] }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
              <Scene product={product} variant={variant} active={active} onPick={setActive} drag={drag} hold={hold} onShown={onShown} />
            </Canvas>
            <span className="pdp__hint">Drag to turn · tap a number</span>
            {active >= 0 && (
              <button type="button" className="pdp__reset" onClick={() => setActive(-1)}>
                See all of it
              </button>
            )}
          </div>

          <div className="pdp__panel">
            <p className="crumbs">
              <Link to="/#shop">Shop</Link> / {product.kind}
            </p>
            <h1 className="pdp__title">{product.name}</h1>
            <p className="pdp__tagline">{product.tagline}</p>
            <p className="pdp__desc">{product.description}</p>
            <p className="pdp__price">{money(product.price)}</p>

            {product.variants && (
              <div className="pdp__block">
                <p className="pdp__label">
                  Colour <span>{colour}</span>
                </p>
                <div className="swatches" role="radiogroup" aria-label="Colour">
                  {product.variants.map((v) => (
                    <button key={v.id} type="button" role="radio" aria-checked={variant === v.id} className="swatch" onClick={() => setVariant(v.id)}>
                      <span className="swatch__dot" style={{ background: v.swatch }} aria-hidden="true" />
                      <span>{v.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="pdp__buy">
              <button
                type="button"
                className="btn btn--clay"
                onClick={addToBag}
              >
                {added ? `Added · ${items.length} in bag` : `Add to bag · ${money(product.price)}`}
              </button>
            </div>
            <p className="pdp__fine">Demo store: nothing is sold or sent.</p>

            <div className="pdp__block">
              <p className="pdp__label">Look closer</p>
              <ol className="feats">
                {product.hotspots.map((h, i) => (
                  <li key={h.id}>
                    <button type="button" className={`feat ${active === i ? "is-on" : ""}`} onClick={() => setActive(active === i ? -1 : i)} aria-pressed={active === i}>
                      <span className="feat__n">{i + 1}</span>
                      <span>
                        <span className="feat__t">{h.title}</span>
                        <span className="feat__d" style={{ display: "block" }}>{h.text}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>

            <div className="pdp__block">
              <p className="pdp__label">Details</p>
              <dl className="specs">
                {product.specs.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        <section className="room" data-reveal>
          <div className="room__text">
            <p className="eyebrow">See it in your room</p>
            <h2 className="section__title">
              Put it on <em>your table.</em>
            </h2>
            <p>On a phone, tap “View in your room” to place the {product.name.toLowerCase()} at its true size. On a computer, drag to turn it.</p>
          </div>
          <RoomViewer product={product} variant={variant} />
        </section>

        <section className="more" data-reveal>
          <p className="eyebrow">Keep looking</p>
          <h2 className="section__title">
            More <em>objects.</em>
          </h2>
          <div className="more__row">
            {others.map((o) => (
              <Link
                key={o.id}
                to={`/product/${o.id}`}
                className="mini"
                style={{ "--card": o.tint } as React.CSSProperties}
                onClick={(e) => {
                  const img = (e.currentTarget as HTMLElement).querySelector("img");
                  if (img) launch({ id: o.id, rect: img.getBoundingClientRect(), src: thumbUrl(o, undefined, "real") });
                }}
              >
                <img src={thumbUrl(o, undefined, "real")} alt="" />
                <span className="mini__name">{o.name}</span>
                <span className="mini__price">{money(o.price)}</span>
              </Link>
            ))}
          </div>
        </section>
      </main>
      <div className="buybar" style={card}>
        <span className="buybar__name">
          {product.name}
          <b>{money(product.price)}</b>
        </span>
        <button
          type="button"
          className="btn btn--clay btn--sm"
          onClick={addToBag}
        >
          Add to bag
        </button>
      </div>
      <div className={`toast ${toast ? "is-on" : ""}`} role="status" aria-live="polite" style={card}>
        {toast ? (
          <>
            <img src={thumbUrl(product, variant, "real")} alt="" />
            <span>
              <b>Added to your bag</b>
              {product.name}
              {colour ? ` · ${colour}` : ""}
            </span>
          </>
        ) : null}
      </div>
      <Footer />
    </>
  );
}
