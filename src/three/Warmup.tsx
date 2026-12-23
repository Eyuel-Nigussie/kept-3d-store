import { Suspense, useEffect, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { ContactShadows } from "@react-three/drei";
import ProductModel from "./ProductModel";
import Studio from "./Studio";
import { VIEW } from "./view";
import { PRODUCTS } from "../data/products";

/**
 * Does the slow first-time work before anyone clicks: loads every product model and compiles the shaders the card
 * pop-out and the product page will need, in hidden canvases set up exactly like theirs. Browsers keep compiled
 * shaders, so the real pop and the real product page start at once instead of stalling on their first frame.
 */
function Compile({ total, onDone }: { total: number; onDone: () => void }) {
  const { gl, scene, camera } = useThree();
  const [ready, setReady] = useState(0);
  const done = useRef(false);
  useEffect(() => {
    if (ready < total || done.current) return;
    done.current = true;
    const finish = () => {
      gl.render(scene, camera); // one real frame, so every program is linked and uploaded
      onDone();
    };
    try {
      gl.compileAsync(scene, camera).then(finish, finish);
    } catch {
      finish();
    }
  }, [ready, total, gl, scene, camera, onDone]);
  return (
    <>
      {PRODUCTS.map((p) => (
        <Suspense key={p.id} fallback={null}>
          <ProductModel
            url={p.model}
            variant={p.variants?.[0].id}
            centered
            softGlass={p.softGlass}
            noTransmission
            print
            onReady={() => setReady((n) => n + 1)}
          />
        </Suspense>
      ))}
    </>
  );
}

function PageCompile({ onDone }: { onDone: () => void }) {
  const { gl, scene, camera } = useThree();
  const [ready, setReady] = useState(0);
  const done = useRef(false);
  useEffect(() => {
    if (ready < PRODUCTS.length || done.current) return;
    done.current = true;
    const finish = () => {
      gl.render(scene, camera);
      onDone();
    };
    try {
      gl.compileAsync(scene, camera).then(finish, finish);
    } catch {
      finish();
    }
  }, [ready, gl, scene, camera, onDone]);
  return (
    <>
      <Studio />
      {PRODUCTS.map((p) => (
        <Suspense key={p.id} fallback={null}>
          <ProductModel url={p.model} variant={p.variants?.[0].id} softGlass={p.softGlass} noTransmission onReady={() => setReady((n) => n + 1)} />
        </Suspense>
      ))}
      <ContactShadows position={[0, 0.001, 0]} opacity={0.42} scale={4} blur={2.6} far={1.6} resolution={512} color="#2a1d15" />
    </>
  );
}

const hidden: React.CSSProperties = { position: "fixed", left: -40, top: 0, width: 8, height: 8, opacity: 0, pointerEvents: "none" };

/** Mount once the page is idle; it removes itself when both warm-ups are done. */
export default function Warmup() {
  const [stage, setStage] = useState<0 | 1 | 2 | 3>(0);
  useEffect(() => {
    const start = () => setStage(1);
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (n: number) => void };
    if (w.requestIdleCallback && w.cancelIdleCallback) {
      const id = w.requestIdleCallback(start, { timeout: 2500 });
      const cancel = w.cancelIdleCallback;
      return () => cancel(id);
    }
    const t = window.setTimeout(start, 1200);
    return () => clearTimeout(t);
  }, []);
  if (stage === 0 || stage === 3) return null;
  return (
    <div style={hidden} aria-hidden="true">
      {stage === 1 && (
        // Set up like the card pop-out's canvas.
        <Canvas gl={{ alpha: true, antialias: true }} camera={{ fov: VIEW.fov, position: VIEW.camera }} dpr={1}>
          <Studio shadows={false} />
          <Compile total={PRODUCTS.length} onDone={() => setStage(2)} />
        </Canvas>
      )}
      {stage === 2 && (
        // Set up like the product page's canvas.
        <Canvas shadows camera={{ fov: 30, position: [0, 1.6, 4.4] }} dpr={1} gl={{ antialias: true, alpha: true }}>
          <PageCompile onDone={() => setStage(3)} />
        </Canvas>
      )}
    </div>
  );
}
