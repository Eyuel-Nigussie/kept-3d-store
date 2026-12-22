import { Suspense, useEffect, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { useParams, useSearchParams } from "react-router-dom";
import ProductModel from "../three/ProductModel";
import Studio from "../three/Studio";
import { productById } from "../data/products";
import { VIEW } from "../three/view";
import { PRINT } from "../three/print";

/** Renders one product exactly as its card shows it, on a transparent background (used to make the card pictures). */
export default function Thumb() {
  const { id = "" } = useParams();
  const [sp] = useSearchParams();
  const p = productById(id);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
  }, []);
  if (!p) return null;
  // ?print=1: the card's printed-illustration picture (the pop-out starts from exactly this).
  const print = sp.get("print") === "1";
  PRINT.uFlat.value = print ? 1 : 0;
  PRINT.uPaperCol.value.set(p.tint);
  return (
    <div style={{ width: "100vw", height: "100vh", background: "transparent" }} data-ready={ready ? "1" : "0"}>
      <Canvas
        gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true }}
        camera={{ fov: VIEW.fov, position: VIEW.camera }}
        onCreated={({ camera }) => camera.lookAt(0, 0, 0)}
        dpr={1}
      >
        <Studio shadows={false} />
        <Suspense fallback={null}>
          <ProductModel
            url={p.model}
            variant={sp.get("v") ?? p.variants?.[0]?.id}
            centered
            softGlass={p.softGlass}
            noTransmission
            print={print}
            rotation={[0, p.pose, 0]}
            scale={VIEW.cardScale * p.fit}
            onReady={() => setTimeout(() => setReady(true), 400)}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
