/** One camera for the card pictures and the pop-out, so a product leaves its card at exactly the size and angle
 *  the card showed it. */
export const VIEW = {
  fov: 30,
  camera: [0, 0.85, 3.1] as [number, number, number],
  /** Scale of a 1-unit product in its card (times the product's own `fit`). */
  cardScale: 1.3,
};
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
