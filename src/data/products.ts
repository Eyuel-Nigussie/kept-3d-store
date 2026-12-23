/** The store's products. Every model is normalised so its largest side is 1 unit, centred, standing on y = 0;
 *  hotspot positions are in those units (x right, y up, z towards the viewer at rotation 0). */

export type Variant = { id: string; label: string; swatch: string };
export type Hotspot = { id: string; title: string; text: string; pos: [number, number, number] };

export type Product = {
  id: string;
  name: string;
  kind: string;
  price: number;
  model: string;
  /** Rotation (y, radians) the product is shown at in its card and when it pops out. */
  pose: number;
  /** Extra scale for small or wide products, so every card reads the same size. */
  fit: number;
  /** Height of the normalised model (largest side = 1), for framing. */
  height: number;
  /** Card and page background colour (warm, one per product). */
  tint: string;
  /** Shelf it sits on in the collection filter. */
  shelf: "Wear" | "Home" | "Collect";
  /** Glass that refracts: drawn as plain transparency on cards and in the pop-out. */
  softGlass?: boolean;
  tagline: string;
  description: string;
  variants?: Variant[];
  hotspots: Hotspot[];
  specs: [string, string][];
};

export const BRAND = "Sundry";

export const PRODUCTS: Product[] = [
  {
    id: "strata-runner",
    name: "Strata Runner",
    kind: "Knit running shoe",
    price: 160,
    model: "/models/MaterialsVariantsShoe.glb",
    pose: -0.55,
    fit: 1.18,
    height: 0.514,
    tint: "#f3cba5",
    shelf: "Wear",
    tagline: "One knit upper. Three moods.",
    description:
      "A seamless knit upper on a cushioned foam sole, with a heel tab you can grab on the way out. Light enough to forget you are wearing it.",
    variants: [
      { id: "midnight", label: "Ocean", swatch: "#2a8fc4" },
      { id: "beach", label: "Blush", swatch: "#e2b9b6" },
      { id: "street", label: "Night", swatch: "#1e1e1e" },
    ],
    hotspots: [
      { id: "knit", title: "Seamless knit", text: "One piece of engineered knit, tighter where you need support and open where you need air.", pos: [0.08, 0.25, 0.19] },
      { id: "heel", title: "Pull tab", text: "A grab loop at the heel, so the shoe slips on without crushing the back.", pos: [-0.4, 0.5, 0.0] },
      { id: "sole", title: "Foam sole", text: "A soft, light foam midsole with a grippy rubber outsole.", pos: [0.25, 0.09, 0.17] },
    ],
    specs: [
      ["Upper", "Engineered knit"],
      ["Sole", "Foam midsole, rubber outsole"],
      ["Weight", "240 g (EU 42)"],
      ["Sizes", "EU 36 – 47"],
    ],
  },
  {
    id: "meridian-chronograph",
    name: "Meridian Chronograph",
    kind: "Sports watch",
    price: 420,
    model: "/models/ChronographWatch.glb",
    pose: 0.35,
    fit: 0.95,
    height: 0.941,
    tint: "#cfd8bc",
    shelf: "Wear",
    tagline: "Built to be looked at closely.",
    description:
      "A sapphire-glass chronograph with a stepped bezel, a quick-change strap and hands that keep real time, right here on the page.",
    variants: [
      { id: "Midnight Gold", label: "Gold", swatch: "#c9a55a" },
      { id: "Surgical White", label: "White", swatch: "#f2f2ef" },
      { id: "Commerce Green", label: "Mint", swatch: "#94cdb0" },
      { id: "Khronos Red", label: "Coral", swatch: "#f0715f" },
    ],
    hotspots: [
      { id: "glass", title: "Sapphire glass", text: "Scratch-resistant crystal over a two-layer dial.", pos: [0.0, 0.48, 0.47] },
      { id: "crown", title: "Pushers and crown", text: "Start, stop and reset the chronograph with a firm, clean click.", pos: [0.36, 0.48, 0.38] },
      { id: "strap", title: "Quick-change strap", text: "Swap straps in seconds without tools.", pos: [0.0, 0.88, 0.25] },
    ],
    specs: [
      ["Case", "46 mm, stepped bezel"],
      ["Glass", "Sapphire crystal"],
      ["Water resistance", "100 m"],
      ["Strap", "Quick-change, carbon-fibre look"],
    ],
  },
  {
    id: "aviator-02",
    name: "Aviator 02",
    kind: "Sunglasses",
    price: 190,
    model: "/models/SunglassesKhronos.glb",
    pose: 0.45,
    fit: 0.86,
    height: 0.357,
    tint: "#edbbae",
    shelf: "Wear",
    tagline: "Thin metal. Deep lenses.",
    description: "A fine wire frame with polarised teardrop lenses that shift colour as they catch the light.",
    hotspots: [
      { id: "lens", title: "Polarised lenses", text: "Cut glare off water and roads; the coating shifts colour at an angle.", pos: [-0.24, 0.17, 0.5] },
      { id: "bridge", title: "Double bridge", text: "Two fine bars keep the frame light and rigid.", pos: [0.0, 0.31, 0.49] },
      { id: "temple", title: "Spring hinges", text: "Temples flex outward for a fit that does not pinch.", pos: [0.47, 0.25, 0.3] },
    ],
    specs: [
      ["Frame", "Stainless steel wire"],
      ["Lenses", "Polarised, UV400"],
      ["Bridge", "Double bar, adjustable nose pads"],
      ["Width", "140 mm"],
    ],
  },
  {
    id: "halo-lamp",
    name: "Halo Glass Lamp",
    kind: "Table lamp",
    price: 240,
    model: "/models/IridescenceLamp.glb",
    pose: 0.3,
    fit: 0.95,
    height: 1,
    tint: "#f2dfa0",
    shelf: "Home",
    softGlass: true,
    tagline: "Clear glass below, a shimmer inside.",
    description: "A clear hand-blown glass base under a linen shade lined with an iridescent film that glows violet and green when the lamp is on.",
    hotspots: [
      { id: "glass", title: "Blown glass", text: "A clear globe, blown by hand, with the steel stem showing through.", pos: [0.0, 0.27, 0.2] },
      { id: "shade", title: "Iridescent lining", text: "Linen outside; inside, a thin film that shifts violet to green, like a soap bubble.", pos: [0.0, 0.8, 0.31] },
      { id: "base", title: "Steel foot", text: "A weighted black steel base keeps it steady.", pos: [0.0, 0.04, 0.16] },
    ],
    specs: [
      ["Base", "Clear hand-blown glass"],
      ["Shade", "Linen, iridescent lining"],
      ["Height", "52 cm"],
      ["Bulb", "E27, warm white LED included"],
    ],
  },
  {
    id: "field-camera",
    name: "Field Camera No. 3",
    kind: "Heritage piece",
    price: 890,
    model: "/models/AntiqueCamera.glb",
    pose: 0.6,
    fit: 1,
    height: 1,
    tint: "#dcc5a8",
    shelf: "Collect",
    tagline: "Restored, working, one of one.",
    description: "A restored folding plate camera on its original wooden tripod. Brass fittings, leather bellows, sold as a single piece.",
    hotspots: [
      { id: "bellows", title: "Leather bellows", text: "Re-lined by hand, light-tight again after a century.", pos: [0.02, 0.96, 0.2] },
      { id: "head", title: "Brass tripod head", text: "Tilts and turns with the original brass fittings.", pos: [-0.06, 0.64, 0.05] },
      { id: "legs", title: "Oak legs", text: "Three oak legs with sliding brass clamps.", pos: [0.1, 0.35, 0.12] },
    ],
    specs: [
      ["Era", "Early 20th century"],
      ["Format", "Folding plate camera"],
      ["Tripod", "Oak and brass, original"],
      ["Condition", "Restored, working"],
    ],
  },
];

export const productById = (id: string) => PRODUCTS.find((p) => p.id === id);
export const money = (n: number) => `$${n.toLocaleString("en-US")}`;
