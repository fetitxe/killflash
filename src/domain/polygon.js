import { required } from './resolution/validation.js';

/** @param {readonly (readonly [number, number])[]} poly */
export function polygonArea(poly) {
  return poly.reduce((sum, a, i) => {
    const b = required(poly[(i + 1) % poly.length]);
    return sum + a[0] * b[1] - b[0] * a[1];
  }, 0) / 2;
}

/** @typedef {[number, number]} Point */
/** @param {Point[]} poly @param {[number, number, number][]} limits */
export function clipPolygon(poly, limits) {
  for (const [nx, ny, d] of limits) {
    if (!poly.length) break;
    /** @type {Point[]} */
    const output = [];
    let a = required(poly.at(-1));
    let da = a[0] * nx + a[1] * ny - d;
    for (const b of poly) {
      const db = b[0] * nx + b[1] * ny - d;
      if ((da <= 0) !== (db <= 0)) {
        const t = da / (da - db);
        output.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
      if (db <= 0) output.push(b);
      a = b;
      da = db;
    }
    poly = output;
  }
  /** @type {Point[]} */
  const clean = [];
  for (const point of poly) {
    const last = clean.at(-1);
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > 1e-8) clean.push(point);
  }
  const first = clean[0], last = clean.at(-1);
  if (clean.length > 1 && first && last && Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-8) clean.pop();
  return clean;
}
