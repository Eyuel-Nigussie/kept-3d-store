# Kept: a 3D product store (working name)

A concept store where every product pops out of its card in photoreal 3D. Portfolio piece by Eyuel Nigussie.

## Run it

```bash
npm install      # first time only
npm run dev      # http://localhost:5173
npm run build    # type-check + production build in dist/
```

Deploy (free): `npx vercel --prod` from this folder. `vercel.json` sends every page route to the app and caches the models.

## What is where

| Path | What |
|---|---|
| `src/data/products.ts` | The five products: names, prices, copy, colourways, hotspots, specs. The brand name is `BRAND`. |
| `src/three/ProductModel.tsx` | Loads a model, normalises it to a 1-unit box, switches colourways (KHR_materials_variants), plays built-in animation. |
| `src/three/Studio.tsx` | Lighting: a generated studio room for reflections plus two lights. No downloads. |
| `src/components/PopOut.tsx` | The card pop-out: the product flies out of its card in 3D, drag to turn, colours, add to bag. |
| `src/pages/Catalogue.tsx` | Home page: hero card, the collection, why 3D. |
| `src/pages/Product.tsx` | Product page: scroll story (turn, hotspots, colours) and "View in your room" (AR on phones, via model-viewer). |
| `src/pages/Thumb.tsx` | `/thumb/<id>?v=<variant>` renders a product exactly as its card shows it, on a transparent background. Used to make `public/thumbs/`. |
| `public/models/` | Optimised models (textures resized and converted to WebP). The watch and sunglasses have their third-party logos replaced with "Kept". |
| `public/thumbs/` | Card pictures, one per product and colourway. Remake them after changing a product's pose, fit or colours. |

Add `?debug` to a product page URL to see every hotspot at once (for placing new ones).

## Credits

3D models from the Khronos glTF Sample Assets: Materials Variants Shoe © 2021 Shopify; Chronograph Watch and Sunglasses
by Eric Chadwick, © Darmstadt Graphics Group; Iridescence Lamp by Eric Chadwick, © Wayfair (all CC BY 4.0, https://creativecommons.org/licenses/by/4.0/);
Antique Camera (CC0). Products, prices and the brand are fictional.
