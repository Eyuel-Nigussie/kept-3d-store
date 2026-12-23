import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import ProductModel from "../three/ProductModel";
import Studio from "../three/Studio";
import { PRINT } from "../three/print";
import { VIEW } from "../three/view";
import type { Product } from "../data/products";

/** Where each popped product is on screen right now, as the square its card picture would need to be to cover it
 *  (so "View details" can start its flight exactly from the 3D product), and a way to hide the 3D at once. */
type Live = { x: number; y: number; side: number; on: boolean; hide: () => void };
const live = new WeakMap<HTMLElement, Live>();

/** The picture-sized square covering the card's 3D product as it stands now, or null if it is not out. */
export function popRect(card: HTMLElement): DOMRect | null {
  const l = live.get(card);
  return l && l.on && l.side > 1 ? new DOMRect(l.x - l.side / 2, l.y - l.side / 2, l.side, l.side) : null;
}

/** Hides the card's 3D product in this very frame (a flight to the product page takes over from it). */
export function hidePop(card: HTMLElement) {
  live.get(card)?.hide();
}

/** Which card is popped, and whether it is coming out or going back. */
export type PopState = { product: Product; card: HTMLElement; variant?: string; closing: boolean };

/** Pointer state shared by the card's listeners and the 3D piece. Turning is by dragging only. */
type Drag = {
  down: boolean;
  over: boolean;
  /** Where the product is on screen (viewport px): only there does a press grab it. */
  hit: { l: number; t: number; r: number; b: number } | null;
  /** The turn the hand asks for (radians), and its fling speed after letting go. */
  yaw: number;
  pitch: number;
  vYaw: number;
  x: number;
  y: number;
  ts: number;
  /** Exact test against the model's own surface (with a little slack), set by the piece. */
  pick: ((x: number, y: number) => boolean) | null;
  pickAt: number;
  pickWas: boolean;
};

/* ------------------------------------------------------------------------------------------------------------
 * Motion. Everything is simulated, not keyframed: a ballistic hop (gravity, a soft restitution for the landing
 * bounce), critically damped springs for the glide, the turn and the tilt, and an under-damped spring for squash
 * and stretch that the landings kick. Integrated in small fixed steps, so it is the same at any frame rate and can
 * be interrupted at any moment without a jump in position or speed.
 * Heights are in "pictures" (1 = the card picture's height); turns in radians.
 * ---------------------------------------------------------------------------------------------------------- */
const SUB = 1 / 240;
const HOP = 0.17; // how high it leaps
const FLIGHT = 0.52; // seconds in the air on the leap
const G = (8 * HOP) / (FLIGHT * FLIGHT);
const V0 = (G * FLIGHT) / 2;
const BOUNCE = 0.34; // restitution: one small rebound, then it stays
const REST_V = 0.16; // below this landing speed it just stays down
const CROUCH = 0.12; // seconds of anticipation before the leap
const FLOURISH = 0.55; // it turns a little as it jumps
const IDLE_SPIN = 0.3; // rad/s once it is out and left alone

type Sim = {
  phase: "wait" | "out" | "back" | "done";
  frames: number;
  time: number;
  launched: boolean;
  landed: boolean;
  airborne: boolean;
  travel: number; // 0: in its picture, 1: standing on the card
  travelV: number;
  h: number; // height above its path, in pictures
  hV: number;
  sq: number; // squash (-) / stretch (+)
  sqV: number;
  yaw: number;
  yawV: number;
  pitch: number;
  pitchV: number;
  roll: number;
  rollV: number;
  flourish: number;
  spin: number;
};

const newSim = (pose: number): Sim => ({
  phase: "wait",
  frames: 0,
  time: 0,
  launched: false,
  landed: false,
  airborne: false,
  travel: 0,
  travelV: 0,
  h: 0,
  hV: 0,
  sq: 0,
  sqV: 0,
  yaw: pose,
  yawV: 0,
  pitch: 0,
  pitchV: 0,
  roll: 0,
  rollV: 0,
  flourish: 0,
  spin: 0,
});

/** One semi-implicit step of a damped spring: the new velocity (the caller advances the position). */
const springV = (x: number, v: number, target: number, w: number, zeta: number, dt: number) =>
  v + (w * w * (target - x) - 2 * zeta * w * v) * dt;

/* ------------------------------------------------------------------------------------------------------------
 * Card -> 3D. The card pictures were rendered by /thumb/:id with VIEW's camera into a square. Here the same camera
 * gets a view offset so that square lands exactly on the card picture, wherever the card is: the model at the
 * origin, at the card scale and pose, then covers its picture pixel for pixel (same angle, same perspective). The
 * card's real CSS transform (lean, hover tilt, lift) is read and applied, so the picture's true on-screen centre
 * and width are used, never a bounding box of a rotated element.
 * ---------------------------------------------------------------------------------------------------------- */
const IDENT = new DOMMatrixReadOnly();
const mats = new Map<string, DOMMatrixReadOnly>();
const parseRotate = (m: DOMMatrix, r: string) => {
  // CSS `rotate`: "<angle>", "x|y|z <angle>" or "<x> <y> <z> <angle>".
  const parts = r.trim().split(/\s+/);
  const deg = (v: string) => (v.endsWith("rad") ? (parseFloat(v) * 180) / Math.PI : v.endsWith("turn") ? parseFloat(v) * 360 : parseFloat(v));
  const a = deg(parts[parts.length - 1]);
  if (parts.length === 1) return m.rotateAxisAngleSelf(0, 0, 1, a);
  if (parts.length === 2) return m.rotateAxisAngleSelf(parts[0] === "x" ? 1 : 0, parts[0] === "y" ? 1 : 0, parts[0] === "z" ? 1 : 0, a);
  return m.rotateAxisAngleSelf(parseFloat(parts[0]), parseFloat(parts[1]), parseFloat(parts[2]), a);
};
/** An element's whole transform: the individual translate / rotate / scale properties, then `transform`. */
const matrixOf = (cs: CSSStyleDeclaration) => {
  const t = cs.transform;
  const tr = cs.translate;
  const ro = cs.rotate;
  const sc = cs.scale;
  const plain = (v: string) => !v || v === "none";
  if (plain(t) && plain(tr) && plain(ro) && plain(sc)) return IDENT;
  const key = `${tr}|${ro}|${sc}|${t}`;
  let m = mats.get(key);
  if (!m) {
    if (mats.size > 400) mats.clear();
    const d = new DOMMatrix();
    if (!plain(tr)) {
      const [x = "0", y = "0", z = "0"] = tr.split(/\s+/);
      d.translateSelf(parseFloat(x) || 0, parseFloat(y) || 0, parseFloat(z) || 0);
    }
    if (!plain(ro)) parseRotate(d, ro);
    if (!plain(sc)) {
      const [x = "1", y = x, z = "1"] = sc.split(/\s+/);
      d.scaleSelf(parseFloat(x), parseFloat(y), parseFloat(z));
    }
    if (!plain(t)) d.multiplySelf(new DOMMatrix(t));
    m = DOMMatrixReadOnly.fromMatrix(d);
    mats.set(key, m);
  }
  return m;
};
const originOf = (s: string, w: number, h: number): [number, number] => {
  const [a = "50%", b = "50%"] = s.split(" ");
  const px = (v: string, size: number) => (v.endsWith("%") ? (parseFloat(v) / 100) * size : parseFloat(v) || 0);
  return [px(a, w), px(b, h)];
};
type XY = { x: number; y: number };

class CardGeometry {
  readonly card: HTMLElement;
  readonly image: HTMLImageElement | null;
  readonly shadow: HTMLElement | null;
  private cs: CSSStyleDeclaration;
  private styles = new Map<HTMLElement, CSSStyleDeclaration>();
  private pt = new DOMPoint();
  private mc: DOMMatrixReadOnly = IDENT;
  private mcx = 0;
  private mcy = 0;
  private a: XY = { x: 0, y: 0 };
  private b: XY = { x: 0, y: 0 };
  /** The card's layout top-left in the viewport (where it would be without its transform). */
  ox = 0;
  oy = 0;
  constructor(card: HTMLElement) {
    this.card = card;
    this.image = card.querySelector<HTMLImageElement>(".pcard__img img");
    this.shadow = card.querySelector<HTMLElement>(".pcard__shadow");
    this.cs = getComputedStyle(card);
  }
  private style(e: HTMLElement) {
    let s = this.styles.get(e);
    if (!s) this.styles.set(e, (s = getComputedStyle(e)));
    return s;
  }
  private apply(m: DOMMatrixReadOnly, tx: number, ty: number, p: XY) {
    const q = this.pt;
    q.x = p.x - tx;
    q.y = p.y - ty;
    q.z = 0;
    q.w = 1;
    const r = m.transformPoint(q);
    p.x = r.x / r.w + tx;
    p.y = r.y / r.w + ty;
  }
  /** Card-local px -> viewport px, through the card's transform. */
  private toScreen(p: XY) {
    if (this.mc !== IDENT) this.apply(this.mc, this.mcx, this.mcy, p);
    p.x += this.ox;
    p.y += this.oy;
    return p;
  }
  /** A point in a descendant's own box -> card-local px, through each transformed box on the way. */
  private local(el: HTMLElement, p: XY) {
    for (let e: HTMLElement | null = el; e && e !== this.card; e = e.offsetParent as HTMLElement | null) {
      const cs = this.style(e);
      const m = matrixOf(cs);
      if (m !== IDENT) {
        const [tx, ty] = originOf(cs.transformOrigin, e.offsetWidth, e.offsetHeight);
        this.apply(m, tx, ty, p);
      }
      p.x += e.offsetLeft;
      p.y += e.offsetTop;
    }
    return p;
  }
  /** Reads the card once (one layout read, a few style reads). False if it is not laid out. */
  measure() {
    const r = this.card.getBoundingClientRect();
    const w = this.card.offsetWidth;
    const h = this.card.offsetHeight;
    if (!w || !h || !r.width) return false;
    this.mc = matrixOf(this.cs);
    [this.mcx, this.mcy] = originOf(this.cs.transformOrigin, w, h);
    // Layout corner = the bounding box minus where the transform throws the corners.
    this.ox = 0;
    this.oy = 0;
    let mx = Infinity;
    let my = Infinity;
    for (let i = 0; i < 4; i++) {
      const s = this.toScreen({ x: i & 1 ? w : 0, y: i & 2 ? h : 0 });
      mx = Math.min(mx, s.x);
      my = Math.min(my, s.y);
    }
    this.ox = r.left - mx;
    this.oy = r.top - my;
    return true;
  }
  /** The picture's on-screen centre and its width across its middle (viewport px). */
  picture(out: { x: number; y: number; side: number }) {
    const img = this.image;
    if (!img) return false;
    const w = img.offsetWidth;
    const h = img.offsetHeight;
    if (!w || !h) return false;
    const a = this.a;
    const b = this.b;
    a.x = 0;
    a.y = h / 2;
    b.x = w;
    b.y = h / 2;
    this.toScreen(this.local(img, a));
    this.toScreen(this.local(img, b));
    out.side = Math.hypot(b.x - a.x, b.y - a.y);
    a.x = w / 2;
    a.y = h / 2;
    this.toScreen(this.local(img, a));
    out.x = a.x;
    out.y = a.y;
    return out.side > 1;
  }
  /** The middle of the contact-shadow spot the product stands on (viewport px). */
  foot(out: XY) {
    const s = this.shadow;
    if (!s) return false;
    out.x = s.offsetWidth / 2;
    out.y = s.offsetHeight / 2;
    this.toScreen(this.local(s, out));
    return true;
  }
  /** The card's layout box in document px (call after measure). */
  layout() {
    return { x: this.ox + window.scrollX, y: this.oy + window.scrollY, w: this.card.offsetWidth, h: this.card.offsetHeight };
  }
  /** A CSS animation (not a transition) is moving the card or a box around it, e.g. a card dealt in. */
  arriving() {
    let e: HTMLElement | null = this.card;
    for (let i = 0; e && i < 5; i++, e = e.parentElement) {
      for (const a of e.getAnimations()) if (!(a instanceof CSSTransition) && a.playState !== "finished" && a.playState !== "idle") return true;
    }
    return false;
  }
  /** The card or its picture is still moving under a CSS transition or animation. */
  settling() {
    return this.card.getAnimations().length > 0 || (this.image?.getAnimations().length ?? 0) > 0;
  }
}

/** Shows or hides the card picture at once, even if the site's CSS gives it an opacity transition. */
function setPicture(img: HTMLElement | null, visible: boolean) {
  if (!img) return;
  const was = img.style.transition;
  img.style.transition = "none";
  img.style.opacity = visible ? "" : "0";
  void getComputedStyle(img).opacity; // apply now, with no transition
  img.style.transition = was;
}

type Region = { x: number; y: number; w: number; h: number };
/** The canvas covers just the card and the air above it, in page coordinates: it scrolls with the page exactly
 *  (never lags behind the card while scrolling) and draws far fewer pixels than a full-screen layer. */
function regionFor(l: Region): Region {
  const docW = document.documentElement.clientWidth;
  const mx = l.w * 0.45;
  let x = Math.max(0, l.x - mx);
  let r = Math.min(docW, l.x + l.w + mx);
  if (r - x < 10) {
    x = l.x;
    r = l.x + l.w;
  }
  const y = Math.max(0, l.y - l.w * 0.75);
  const b = l.y + l.h + l.w * 0.15;
  return { x: Math.round(x), y: Math.round(y), w: Math.round(r - x), h: Math.round(b - y) };
}

function Piece({
  pop,
  drag,
  geo,
  region,
  host,
  onClosed,
}: {
  pop: PopState;
  drag: React.MutableRefObject<Drag>;
  geo: CardGeometry;
  region: React.MutableRefObject<Region>;
  host: React.RefObject<HTMLDivElement>;
  onClosed: () => void;
}) {
  const { product, variant, closing } = pop;
  const { camera, size, gl, scene } = useThree();
  const compiled = useRef(0); // 0: not yet, 1: compiling, 2: ready to draw
  const outer = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const ready = useRef(false);
  const sim = useRef<Sim>(newSim(product.pose));
  const closingRef = useRef(closing);
  closingRef.current = closing;
  const done = useRef(false);
  const reduced = useMemo(() => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches, []);

  // Scratch objects, made once (nothing is allocated per frame).
  const tmp = useMemo(
    () => ({
      pic: { x: 0, y: 0, side: 0 },
      foot2: { x: 0, y: 0 },
      foot: new THREE.Vector3(),
      ray: new THREE.Raycaster(),
      ndc: new THREE.Vector2(),
      plane: new THREE.Plane(),
      dir: new THREE.Vector3(),
      zero: new THREE.Vector3(),
      euler: new THREE.Euler(),
      rot: new THREE.Matrix4(),
      v: new THREE.Vector3(),
      inv: new THREE.Matrix4(),
      rel: new THREE.Matrix4(),
      sx: new Float32Array(0),
      sy: new Float32Array(0),
    }),
    [],
  );
  /** A sample of the model's surface points in the inner group's space: where its feet are and its outline. */
  const points = useRef<Float32Array | null>(null);

  useEffect(() => {
    PRINT.uPaperCol.value.set(product.tint);
    PRINT.uDepth.value = 1;
    PRINT.uFlat.value = 0; // the card picture is the photoreal render, so the model is drawn as itself
  }, [product]);

  // Is a screen point on the product itself, not just inside its box? Each frame the model's surface points are
  // projected into rows; a row keeps the span its points cover. A point is on the product if it falls in the span
  // of its row or the rows next to it (a few pixels of slack, so thin things are easy to grab).
  const ROWS = 48;
  const spans = useMemo(() => new Float32Array(ROWS * 2), []);
  useEffect(() => {
    const d = drag.current;
    d.pick = (x, y) => {
      const h = d.hit;
      if (!h) return false;
      const top = h.t + 8; // the spans are over the box without its slack
      const r = Math.floor(((y - top) / Math.max(1, h.b - 8 - top)) * ROWS);
      for (let i = Math.max(0, r - 1); i <= Math.min(ROWS - 1, r + 1); i++) {
        const lo = spans[i * 2];
        const hi = spans[i * 2 + 1];
        if (hi >= lo && x >= lo - 8 && x <= hi + 8) return true;
      }
      return false;
    };
    return () => {
      d.pick = null;
    };
  }, [drag, spans]);

  useEffect(() => {
    const d = drag.current;
    d.yaw = 0;
    d.pitch = 0;
    d.vYaw = 0;
    d.hit = null;
    // "wait" until the model has taken over from the picture, then "out" (lets the card's lean wait for it).
    geo.card.dataset.pop = "wait";
    return () => {
      delete geo.card.dataset.pop;
      // Leaving early (another page): never leave the card without its picture.
      setPicture(geo.image, true);
      if (geo.shadow) {
        geo.shadow.style.opacity = "";
        geo.shadow.style.transform = "";
      }
      drag.current.hit = null;
    };
  }, [drag, geo]);

  const samplePoints = () => {
    const k = inner.current;
    if (!k) return;
    k.updateMatrixWorld(true);
    tmp.inv.copy(k.matrixWorld).invert();
    const meshes: THREE.Mesh[] = [];
    let total = 0;
    k.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry?.attributes.position) {
        meshes.push(m);
        total += m.geometry.attributes.position.count;
      }
    });
    if (!total) return;
    const stride = Math.max(1, Math.ceil(total / 3000));
    const out: number[] = [];
    for (const m of meshes) {
      const pos = m.geometry.attributes.position;
      tmp.rel.multiplyMatrices(tmp.inv, m.matrixWorld);
      for (let i = 0; i < pos.count; i += stride) {
        tmp.v.fromBufferAttribute(pos, i).applyMatrix4(tmp.rel);
        out.push(tmp.v.x, tmp.v.y, tmp.v.z);
      }
    }
    points.current = new Float32Array(out);
  };

  const liveRef = useRef<Live>({ x: 0, y: 0, side: 0, on: false, hide: () => {} });
  useEffect(() => {
    const l = liveRef.current;
    l.hide = () => {
      const el = host.current;
      if (!el) return;
      el.style.visibility = "hidden";
      // If the page doesn't change after all (opened in a new tab), bring it back once the flyer has gone.
      window.setTimeout(() => el.isConnected && (el.style.visibility = ""), 1600);
    };
    live.set(geo.card, l);
    return () => {
      l.on = false;
      if (live.get(geo.card) === l) live.delete(geo.card);
    };
  }, [geo, host]);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    onClosed();
  };

  useFrame((_, rawDt) => {
    const g = outer.current;
    const k = inner.current;
    if (!g || !k) return;
    const img = geo.image;
    const S = sim.current;
    const d = drag.current;
    const W = size.width;
    const H = size.height;
    if (S.phase === "done") {
      g.visible = false;
      return;
    }

    // Read the card (one layout read per frame) and keep the canvas over it.
    if (!geo.measure() || !geo.picture(tmp.pic)) {
      // The card is gone or hidden: nothing to draw; if it was asked back, it is back.
      g.visible = false;
      if (closingRef.current) {
        S.phase = "done";
        setPicture(img, true);
        finish();
      }
      return;
    }
    const reg = region.current;
    const nr = regionFor(geo.layout());
    if ((nr.x !== reg.x || nr.y !== reg.y) && nr.w === reg.w && nr.h === reg.h && host.current) {
      // The layout moved (not a resize): move the canvas with it, no re-allocation.
      reg.x = nr.x;
      reg.y = nr.y;
      host.current.style.left = `${nr.x}px`;
      host.current.style.top = `${nr.y}px`;
    }
    const cx0 = reg.x - window.scrollX; // viewport -> canvas px
    const cy0 = reg.y - window.scrollY;

    // The card camera, offset so its square frame sits exactly on the card picture.
    const cam = camera as THREE.PerspectiveCamera;
    const side = tmp.pic.side;
    cam.fov = VIEW.fov;
    cam.aspect = 1;
    cam.setViewOffset(side, side, -(tmp.pic.x - cx0 - side / 2), -(tmp.pic.y - cy0 - side / 2), W, H);
    cam.updateMatrixWorld();

    if (!ready.current) {
      g.visible = false;
      if (closingRef.current) {
        S.phase = "done";
        finish();
      }
      return;
    }
    if (!points.current) samplePoints();

    const closingNow = closingRef.current;
    if (S.phase === "wait") {
      if (closingNow) {
        // Asked back before it ever came out: nothing to undo.
        S.phase = "done";
        g.visible = false;
        finish();
        return;
      }
      // Before the swap: the picture itself must be loaded (the hero swaps products), the card must not be in the
      // middle of being dealt in, and the model's shaders must be compiled (off the main thread where the GPU allows)
      // so the first frames don't stall.
      S.time += rawDt;
      const waiting = (img && (!img.complete || !img.naturalWidth)) || (geo.arriving() && S.time < 1.2);
      if (compiled.current === 0) {
        compiled.current = 1;
        const done = () => (compiled.current = 2);
        try {
          gl.compileAsync(g, cam, scene).then(done, done);
        } catch {
          done();
        }
      }
      g.visible = false;
      if (waiting || compiled.current !== 2) return;
    }

    // --- simulate ---------------------------------------------------------------------------------------------
    const pose = product.pose;
    let dt = Math.min(rawDt, 1 / 20); // a long stall slows the motion down rather than jumping it
    if (S.phase === "wait") {
      // Frame 1: the model is drawn on top of its picture (the same pixels), picture still showing.
      // Frame 2: the picture goes and the motion starts. No flash, no gap, no double.
      S.frames++;
      dt = 0;
      if (S.frames >= 2) {
        setPicture(img, false);
        S.phase = "out";
        geo.card.dataset.pop = "out";
      }
      S.time = 0;
    }
    if (S.phase === "out" && closingNow) {
      S.phase = "back";
      S.time = 0;
      S.airborne = false; // from here the height glides on a spring, from wherever it is
      if (!reduced) {
        S.hV += 0.8; // a little lift first
        S.sqV += 0.9;
      }
      // Turn back the short way.
      const turn = Math.PI * 2;
      const off = Math.round((S.yaw - pose) / turn) * turn;
      S.yaw -= off;
      d.yaw -= off;
      d.vYaw = 0;
      d.down = false;
    }

    const steps = Math.ceil(dt / SUB - 1e-6);
    const h = steps ? dt / steps : 0;
    const out = S.phase === "out";
    for (let i = 0; i < steps; i++) {
      S.time += h;
      if (out) {
        // The hand's turn, its fling, and the slow idle spin when left alone.
        if (!d.down) {
          d.yaw += d.vYaw * h;
          d.vYaw *= Math.exp(-3.2 * h);
          d.pitch *= Math.exp(-1.1 * h); // slowly comes back upright
        }
        // The slow spin carries on whether or not the cursor is over it: only a drag turns the product.
        const idle = S.landed && !d.down && Math.abs(d.vYaw) < 0.15;
        S.spin += ((idle ? IDLE_SPIN : 0) - S.spin) * (1 - Math.exp(-1.6 * h));
        d.yaw += S.spin * h;
      }

      let travelT = 0;
      let sqT = 0;
      let yawT = pose;
      let pitchT = 0;
      let rollT = 0;
      let wTravel = 7.2;
      let wYaw = 7.5;
      if (out) {
        wTravel = 9.5;
        if (!S.launched && S.time < CROUCH && !reduced) sqT = -0.06; // gather
        if (!S.launched && (S.time >= CROUCH || reduced)) {
          S.launched = true;
          S.airborne = !reduced;
          S.hV = reduced ? 0 : V0;
          S.flourish = reduced ? 0 : FLOURISH;
          if (reduced) S.landed = true;
        }
        if (S.launched) {
          travelT = 1;
          yawT = pose + S.flourish + d.yaw;
          pitchT = d.pitch;
        }
        if (S.airborne) {
          sqT = (0.05 * Math.abs(S.hV)) / V0; // stretch with speed, round at the top
          rollT = (-0.035 * S.hV) / V0;
        }
        if (d.down) wYaw = 18;
        else if (S.landed) wYaw = 9;
      }

      S.travelV = springV(S.travel, S.travelV, travelT, wTravel, 1, h);
      S.travel += S.travelV * h;
      S.yawV = springV(S.yaw, S.yawV, yawT, wYaw, 1, h);
      S.yaw += S.yawV * h;
      S.pitchV = springV(S.pitch, S.pitchV, pitchT, d.down ? 18 : 8, 1, h);
      S.pitch += S.pitchV * h;
      S.rollV = springV(S.roll, S.rollV, rollT, 14, 1, h);
      S.roll += S.rollV * h;
      S.sqV = springV(S.sq, S.sqV, sqT, 26, 0.55, h);
      S.sq += S.sqV * h;

      if (S.airborne) {
        // A real hop: gravity, then a soft landing that bounces once, smaller, and stays.
        S.hV -= G * h;
        S.h += S.hV * h;
        if (S.h <= 0 && S.hV < 0) {
          const hit = -S.hV;
          S.h = 0;
          S.landed = true;
          S.sqV -= 2.6 * hit; // the landing squashes it; the spring brings it back
          const up = hit * BOUNCE;
          if (up < REST_V) {
            S.hV = 0;
            S.airborne = false;
          } else S.hV = up;
        }
      } else if (S.phase === "back") {
        S.hV = springV(S.h, S.hV, 0, 7.5, 1, h);
        S.h += S.hV * h;
      } else {
        S.h = 0;
        S.hV = 0;
      }
    }

    // --- place it --------------------------------------------------------------------------------------------
    const base = VIEW.cardScale * product.fit;
    const pic = 2 * camera.position.length() * Math.tan(((VIEW.fov / 2) * Math.PI) / 180); // the picture, in world units
    const sY = 1 + S.sq;
    const lat = 1 / Math.sqrt(Math.max(0.5, sY));
    g.scale.set(base * lat, base * sY, base * lat);
    k.rotation.set(S.pitch, S.yaw, S.roll);

    // Lowest point of the model at this turn (unscaled), from its own surface points.
    tmp.euler.set(S.pitch, S.yaw, S.roll);
    tmp.rot.makeRotationFromEuler(tmp.euler);
    const e = tmp.rot.elements;
    const P = points.current;
    let minY = -0.5;
    if (P && P.length) {
      minY = Infinity;
      for (let i = 0; i < P.length; i += 3) {
        const y = e[1] * P[i] + e[5] * P[i + 1] + e[9] * P[i + 2];
        if (y < minY) minY = y;
      }
    }
    // Where it stands: the contact shadow's middle, on the plane through the picture's centre.
    cam.getWorldDirection(tmp.dir);
    tmp.plane.setFromNormalAndCoplanarPoint(tmp.dir, tmp.zero);
    let footOk = false;
    if (geo.foot(tmp.foot2)) {
      tmp.ndc.set(((tmp.foot2.x - cx0) / W) * 2 - 1, -((tmp.foot2.y - cy0) / H) * 2 + 1);
      tmp.ray.setFromCamera(tmp.ndc, cam);
      footOk = !!tmp.ray.ray.intersectPlane(tmp.plane, tmp.foot);
    }
    if (!footOk) tmp.foot.set(0, -0.3 * pic, 0);
    // In the picture its centre is at the origin; standing, its lowest point is on the spot. Squash keeps the feet
    // planted; the hop lifts it straight up.
    const u = S.travel;
    const bottom = (1 - u) * (base * minY) + u * tmp.foot.y + S.h * pic;
    g.position.set(u * tmp.foot.x, bottom - base * sY * minY, u * tmp.foot.z);
    g.visible = true;

    // The photo-sized square around it now: the picture square moved to where its centre is, sized by its depth.
    {
      const l = liveRef.current;
      tmp.v.copy(g.position).project(cam);
      l.x = ((tmp.v.x + 1) / 2) * W + cx0;
      l.y = ((1 - tmp.v.y) / 2) * H + cy0;
      const d0 = -tmp.dir.dot(cam.position);
      const d1 = tmp.dir.dot(tmp.v.copy(g.position).sub(cam.position));
      l.side = side * (d1 > 1e-3 ? d0 / d1 : 1);
      l.on = S.phase === "out" || S.phase === "back";
    }

    // Its outline on screen, for grabbing: only once it has landed, never on the way back.
    if (S.phase === "out" && S.landed && P) {
      g.updateMatrixWorld(true);
      const m = k.matrixWorld;
      let l = Infinity;
      let t = Infinity;
      let r = -Infinity;
      let b = -Infinity;
      const n = P.length / 3;
      const sx = tmp.sx.length >= n ? tmp.sx : (tmp.sx = new Float32Array(n));
      const sy = tmp.sy.length >= n ? tmp.sy : (tmp.sy = new Float32Array(n));
      for (let i = 0, j = 0; i < P.length; i += 3, j++) {
        tmp.v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(m).project(cam);
        const x = ((tmp.v.x + 1) / 2) * W + cx0;
        const y = ((1 - tmp.v.y) / 2) * H + cy0;
        sx[j] = x;
        sy[j] = y;
        if (x < l) l = x;
        if (x > r) r = x;
        if (y < t) t = y;
        if (y > b) b = y;
      }
      for (let i = 0; i < ROWS; i++) {
        spans[i * 2] = Infinity;
        spans[i * 2 + 1] = -Infinity;
      }
      const rowH = Math.max(1, b - t) / ROWS;
      for (let j = 0; j < n; j++) {
        const row = Math.min(ROWS - 1, Math.floor((sy[j] - t) / rowH));
        if (sx[j] < spans[row * 2]) spans[row * 2] = sx[j];
        if (sx[j] > spans[row * 2 + 1]) spans[row * 2 + 1] = sx[j];
      }
      // Long straight parts (a tripod leg) have points only at their ends: an empty row takes the spans of the
      // nearest filled rows above and below it.
      for (let i = 0; i < ROWS; i++) {
        if (spans[i * 2 + 1] >= spans[i * 2]) continue;
        let a = i - 1;
        while (a >= 0 && !(spans[a * 2 + 1] >= spans[a * 2])) a--;
        let c = i + 1;
        while (c < ROWS && !(spans[c * 2 + 1] >= spans[c * 2])) c++;
        if (a < 0 && c >= ROWS) continue;
        if (a < 0) a = c;
        if (c >= ROWS) c = a;
        spans[i * 2] = Math.min(spans[a * 2], spans[c * 2]);
        spans[i * 2 + 1] = Math.max(spans[a * 2 + 1], spans[c * 2 + 1]);
      }
      const hit = d.hit ?? (d.hit = { l: 0, t: 0, r: 0, b: 0 });
      hit.l = l - 8;
      hit.t = t - 8;
      hit.r = r + 8;
      hit.b = b + 8;
    } else d.hit = null;

    const shadow = geo.shadow;
    if (shadow) {
      // On the card under the product: dark and tight on the floor, faint and wide in the air.
      const lift = Math.min(1, Math.max(0, S.h / HOP));
      const on = Math.min(1, Math.max(0, u));
      shadow.style.opacity = (on * (0.95 - 0.65 * lift)).toFixed(3);
      shadow.style.transform = `translateX(-50%) scale(${((0.7 + 0.3 * on) * (1 + 0.35 * lift)).toFixed(4)})`;
    }

    // Back home: once it rests exactly in its picture and the card is flat again, swap in one frame: the model is
    // not drawn in this frame, and the picture shows in it.
    if (S.phase === "back") {
      const still =
        Math.abs(S.travel) < 0.003 &&
        Math.abs(S.travelV) < 0.03 &&
        Math.abs(S.h) < 0.002 &&
        Math.abs(S.yaw - pose) < 0.004 &&
        Math.abs(S.pitch) < 0.004 &&
        Math.abs(S.roll) < 0.004 &&
        Math.abs(S.sq) < 0.004;
      if ((still && !geo.settling()) || S.time > 2.2) {
        S.phase = "done";
        g.visible = false;
        liveRef.current.on = false;
        setPicture(img, true);
        delete geo.card.dataset.pop;
        if (shadow) {
          shadow.style.opacity = "";
          shadow.style.transform = "";
        }
        d.hit = null;
        finish();
      }
    }
  });

  return (
    <group ref={outer} visible={false}>
      <group ref={inner}>
        <Suspense fallback={null}>
          <ProductModel
            url={product.model}
            variant={variant}
            centered
            softGlass={product.softGlass}
            noTransmission
            print
            onReady={() => {
              ready.current = true;
            }}
          />
        </Suspense>
      </group>
    </group>
  );
}

/** The product jumps out of its card in 3D, stands on the card, and goes back into its picture. */
export default function CardPop({ pop, onClosed }: { pop: PopState; onClosed: () => void }) {
  const drag = useRef<Drag>({ down: false, over: false, hit: null, yaw: 0, pitch: 0, vYaw: 0, x: 0, y: 0, ts: 0, pick: null, pickAt: 0, pickWas: false });
  const host = useRef<HTMLDivElement>(null);

  // A fresh piece for each pop: a new card, a new product, or the same card popped again after going back.
  const sess = useRef<{ n: number; card: HTMLElement | null; product: Product | null; closing: boolean }>({ n: 0, card: null, product: null, closing: true });
  const s = sess.current;
  if (pop.card !== s.card || pop.product !== s.product || (s.closing && !pop.closing)) s.n++;
  s.card = pop.card;
  s.product = pop.product;
  s.closing = pop.closing;
  const key = s.n;

  const geo = useMemo(() => new CardGeometry(pop.card), [pop.card]);
  const region = useRef<Region>({ x: 0, y: 0, w: 1, h: 1 });
  const [reg, setReg] = useState<Region | null>(null);
  useLayoutEffect(() => {
    const place = () => {
      if (!geo.measure()) return;
      const r = regionFor(geo.layout());
      region.current = r;
      setReg((o) => (o && o.x === r.x && o.y === r.y && o.w === r.w && o.h === r.h ? o : r));
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [geo]);

  // Turning is by drag only: press on the product and drag (or swipe), and it follows the hand with a soft ease and
  // keeps a little spin after you let go. Hovering only shows the grab cursor. Anywhere else on the card is just
  // card: a click there puts the product back (handled by the card).
  useEffect(() => {
    const el = pop.card;
    const d = drag.current;
    const inBox = (e: PointerEvent) => {
      const h = d.hit;
      return !!h && e.clientX >= h.l && e.clientX <= h.r && e.clientY >= h.t && e.clientY <= h.b;
    };
    const onProduct = (e: PointerEvent) => inBox(e) && (!d.pick || d.pick(e.clientX, e.clientY));
    /** Hover only drives the cursor, so it is checked at most every 80 ms. */
    const hovering = (e: PointerEvent) => {
      if (!inBox(e)) return (d.pickWas = false);
      if (e.timeStamp - d.pickAt < 80) return d.pickWas;
      d.pickAt = e.timeStamp;
      return (d.pickWas = !d.pick || d.pick(e.clientX, e.clientY));
    };
    const setOver = (v: boolean) => {
      d.over = v;
      el.classList.toggle("is-grab", v || d.down);
    };
    const down = (e: PointerEvent) => {
      delete el.dataset.grabbed;
      if ((e.target as HTMLElement).closest(".pcard__actions, .dots, a") || !onProduct(e)) return;
      el.dataset.grabbed = "1"; // tells the card this press was on the product, not a click on the card
      d.down = true;
      d.vYaw = 0;
      d.x = e.clientX;
      d.y = e.clientY;
      d.ts = e.timeStamp;
      el.classList.add("is-grab", "is-dragging");
      el.setPointerCapture?.(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (d.down) {
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        const turn = dx * 0.011;
        d.yaw += turn;
        d.pitch = THREE.MathUtils.clamp(d.pitch + dy * 0.006, -0.5, 0.6);
        const ms = e.timeStamp - d.ts;
        if (ms > 0.5) d.vYaw += (THREE.MathUtils.clamp(turn / (ms / 1000), -14, 14) - d.vYaw) * Math.min(1, ms / 60);
        d.x = e.clientX;
        d.y = e.clientY;
        d.ts = e.timeStamp;
        return;
      }
      if (e.pointerType === "mouse") setOver(hovering(e));
    };
    const up = (e: PointerEvent) => {
      if (!d.down) return;
      d.down = false;
      if (e.timeStamp - d.ts > 90) d.vYaw = 0; // held still before letting go: no fling
      el.classList.remove("is-dragging");
      setOver(e.pointerType === "mouse" && onProduct(e));
    };
    const leave = () => {
      if (!d.down) setOver(false);
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", leave);
      el.classList.remove("is-grab", "is-dragging");
      delete el.dataset.grabbed;
      d.down = false;
      d.over = false;
    };
  }, [pop.card]);

  useEffect(
    () => () => {
      PRINT.uFlat.value = 0;
      PRINT.uDepth.value = 1;
    },
    [],
  );

  if (!reg) return null;
  return createPortal(
    <div
      ref={host}
      className="popcanvas"
      aria-hidden="true"
      style={{ position: "absolute", inset: "auto", left: reg.x, top: reg.y, width: reg.w, height: reg.h, pointerEvents: "none" }}
    >
      <Canvas
        gl={{ alpha: true, antialias: true }}
        camera={{ fov: VIEW.fov, position: VIEW.camera }}
        onCreated={({ camera }) => {
          camera.lookAt(0, 0, 0);
          camera.updateMatrixWorld();
        }}
        dpr={[1, 2]}
        style={{ pointerEvents: "none" }}
      >
        <Studio shadows={false} />
        <Piece key={key} pop={pop} drag={drag} geo={geo} region={region} host={host} onClosed={onClosed} />
      </Canvas>
    </div>,
    document.body,
  );
}
