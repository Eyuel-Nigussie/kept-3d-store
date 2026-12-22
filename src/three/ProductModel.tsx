import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import type { GLTF } from "three-stdlib";
import { patchAll } from "./print";

type Assoc = { meshes?: number; primitives?: number };
type VariantMapping = { material: number; variants: number[] };

/**
 * One product model: loaded once, cloned per use (so the pop-out and the product page can each have their own),
 * normalised to a 1-unit box standing on y = 0, with live material variants and any built-in animation.
 */

/** How solid see-through glass should look without transmission: clear glass almost vanishes, tinted glass keeps its tint. */
function glassOpacity(m: THREE.MeshPhysicalMaterial, soft: boolean) {
  if (soft) return 0.28;
  const tint = m.color.clone().multiply(m.attenuationColor ?? new THREE.Color(1, 1, 1));
  const lum = 0.2126 * tint.r + 0.7152 * tint.g + 0.0722 * tint.b;
  return THREE.MathUtils.clamp(0.12 + 0.8 * (1 - lum), 0.12, 0.9);
}

export default function ProductModel({
  url,
  variant,
  onReady,
  centered = false,
  softGlass = false,
  noTransmission = false,
  print = false,
  ...group
}: {
  url: string;
  variant?: string;
  onReady?: () => void;
  /** Centre the model on its middle instead of standing it on y = 0 (cards and the pop-out). */
  centered?: boolean;
  /** Draw see-through glass as plain transparency (glass that refracts shows nothing over a transparent canvas). */
  softGlass?: boolean;
  /** Draw see-through glass as plain transparency: needed over a transparent canvas, where transmission shows black. */
  noTransmission?: boolean;
  /** Can be drawn as a printed illustration (see print.ts): used by the card pop-out. */
  print?: boolean;
} & JSX.IntrinsicElements["group"]) {
  const gltf = useGLTF(url) as unknown as GLTF;

  // Clone, and keep a link from each cloned mesh back to the original's glTF association (for variants).
  const { root, links, scale, offset } = useMemo(() => {
    const root = gltf.scene.clone(true);
    const originals: THREE.Object3D[] = [];
    gltf.scene.traverse((o) => originals.push(o));
    const clones: THREE.Object3D[] = [];
    root.traverse((o) => clones.push(o));
    const links: { mesh: THREE.Mesh; assoc: Assoc; base: THREE.Material | THREE.Material[] }[] = [];
    clones.forEach((c, i) => {
      if ((c as THREE.Mesh).isMesh) {
        const m = c as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;
        if (softGlass || noTransmission) {
          const soften = (mt: THREE.Material) => {
            const pm = mt as THREE.MeshPhysicalMaterial;
            if (!pm.transmission) return mt;
            const c = pm.clone();
            c.transmission = 0;
            c.transparent = true;
            c.opacity = glassOpacity(c, softGlass);
            c.depthWrite = false;
            return c;
          };
          m.material = Array.isArray(m.material) ? m.material.map(soften) : soften(m.material);
        }
        if (print) patchAll(m.material);
        const assoc = (gltf.parser.associations.get(originals[i]) ?? {}) as Assoc;
        links.push({ mesh: m, assoc, base: m.material });
      }
    });
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const scale = 1 / Math.max(size.x, size.y, size.z);
    const center = box.getCenter(new THREE.Vector3());
    const offset = new THREE.Vector3(-center.x * scale, -(centered ? center.y : box.min.y) * scale, -center.z * scale);
    return { root, links, scale, offset };
  }, [gltf, centered, softGlass, noTransmission, print]);

  // Material variants (KHR_materials_variants). `variantsReady` turns true once the asked-for variant is on every
  // mesh (they load asynchronously), so callers never see a frame in the wrong colour.
  const [variantsReady, setVariantsReady] = useState(false);
  useEffect(() => {
    const ext = (gltf.parser.json as any).extensions?.KHR_materials_variants;
    if (!ext) {
      setVariantsReady(true);
      return;
    }
    const names: string[] = ext.variants.map((v: { name: string }) => v.name);
    const vi = variant ? names.indexOf(variant) : -1;
    let cancelled = false;
    const pending: Promise<void>[] = [];
    for (const { mesh, assoc, base } of links) {
      if (assoc.meshes === undefined) continue;
      const prim = (gltf.parser.json as any).meshes[assoc.meshes].primitives[assoc.primitives ?? 0];
      const mappings: VariantMapping[] | undefined = prim?.extensions?.KHR_materials_variants?.mappings;
      const hit = vi >= 0 ? mappings?.find((m) => m.variants.includes(vi)) : undefined;
      if (!hit) {
        mesh.material = base;
        continue;
      }
      pending.push(
        gltf.parser.getDependency("material", hit.material).then((mat: THREE.Material) => {
          if (cancelled) return;
          if ((softGlass || noTransmission) && (mat as THREE.MeshPhysicalMaterial).transmission) {
            const c = (mat as THREE.MeshPhysicalMaterial).clone();
            c.transmission = 0;
            c.transparent = true;
            c.opacity = glassOpacity(c, softGlass);
            c.depthWrite = false;
            mat = c;
          }
          if (print) patchAll(mat);
          mesh.material = mat;
        }),
      );
    }
    Promise.all(pending).then(
      () => !cancelled && setVariantsReady(true),
      () => !cancelled && setVariantsReady(true),
    );
    return () => {
      cancelled = true;
    };
  }, [variant, gltf, links, print, softGlass, noTransmission]);

  // Built-in animation (the watch's hands keep time).
  const mixer = useMemo(() => {
    if (!gltf.animations?.length) return null;
    const mx = new THREE.AnimationMixer(root);
    gltf.animations.forEach((clip) => mx.clipAction(clip).play());
    return mx;
  }, [gltf, root]);
  useFrame((_, dt) => mixer?.update(dt));

  // Ready = loaded, cloned, and wearing the right materials (called once).
  const ready = useRef(false);
  useEffect(() => {
    if (variantsReady && !ready.current) {
      ready.current = true;
      onReady?.();
    }
  }, [onReady, variantsReady]);

  return (
    <group {...group}>
      <primitive object={root} scale={scale} position={offset} />
    </group>
  );
}
