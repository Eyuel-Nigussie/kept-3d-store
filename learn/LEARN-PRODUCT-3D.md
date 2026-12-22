# Product 3D: what to learn by hand

Things from this project that AI did for you, but that are worth doing yourself in Blender because they need your eye.

## 1. Removing or replacing a logo on a model (texture painting)
**What happened:** the free watch had other companies' logos printed on its dial, clasp and case back, and the sunglasses had one on the temple. I swapped them for "Kept" by editing the texture images.
**Learn in Blender:** UV Editing workspace → see how the flat texture image wraps onto the 3D surface. Texture Paint mode → clone or fill over a logo, then paint or stamp your own. Export as glTF.
**Practice:** open `public/models/ChronographWatch.glb` in Blender (File › Import › glTF), find "Kept" on the dial in the UV editor, and replace it with your own mark.

## 2. Product lighting
**What happened:** one generated studio room plus a warm key light and a cool rim light (`src/three/Studio.tsx`).
**Learn in Blender:** a three-point light setup (key, fill, rim) and an HDRI from Poly Haven. Light a watch so the metal shows clean highlights without blowing out. This is pure taste and the most valuable product-visual skill.

## 3. Materials that sell: glass, metal, fabric
**What happened:** the lamp's refracting glass rendered as a white blob on a transparent background, so it is drawn as plain transparency on cards. The shoe's knit and the watch's metal come straight from the model.
**Learn in Blender:** Principled BSDF: Transmission and IOR (glass), Metallic and Roughness (brushed vs polished metal), Sheen (fabric, velvet).

## 4. Colourways (material variants)
**What happened:** the shoe and watch carry several material sets in one file (KHR_materials_variants), and the site switches between them.
**Learn:** in Blender, make 2–3 material versions of one object; export with the glTF "Variants" add-on (or set them up in the free gltf.report / Khronos viewer). Real clients will hand you products in several colours.

## 5. Making your own product model
**Next step:** model one simple product yourself (a bottle, a mug, a speaker) with subdivision and bevels, texture it, and add it to `src/data/products.ts`. That turns this from "a store built on sample models" into your own work.
