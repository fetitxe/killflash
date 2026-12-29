/** @import { Mesh } from '../application/ports.js' */
import { ParameterError, required } from '../domain/resolution/validation.js';
/** @import { FitPlan, Travel } from './ports.js' */
/** @typedef {[number, number, number]} Vertex */
export const cartridgeFields = Object.freeze(['cartridgeClearance', 'cartridgeAxialPlay', 'gridStandOff', 'cartDiameter', 'cartridgeRim']);

/** @param {Travel} travel @param {number} lateral @param {number} axial */
export function displacement(travel, lateral, axial) {
  const x = travel.radial * lateral / 100;
  const z = (axial < 0 ? -travel.low : travel.high) * axial / 100;
  return { x, z };
}

// Clip each face to the open Z interval of a swept cylinder. The closest
// projected point need not be a mesh vertex (e.g. the centre of a flat).
/** @param {Vertex[]} vertices @param {number} z @param {number} sign */
function clip(vertices, z, sign) {
  /** @type {Vertex[]} */
  const out = [];
  let a = required(vertices.at(-1));
  for (const b of vertices) {
    const keep = sign * (b[2] - z) >= 0;
    if (keep !== (sign * (a[2] - z) >= 0)) {
      const u = (z - a[2]) / (b[2] - a[2]);
      out.push([a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1]), z]);
    }
    if (keep) out.push(b);
    a = b;
  }
  return out;
}

/** @param {Mesh} mesh @param {number} start @param {number} end */
function boreRadius({ positions: v, indices }, start, end) {
  const lo = Math.fround(start), hi = Math.fround(end);
  if (lo >= hi) return Infinity;
  let best = Infinity;
  /** @param {number} j @returns {Vertex} */
  const point = j => [required(v[j]), required(v[j + 1]), required(v[j + 2])];
  for (let i = 0; i < indices.length; i += 3) {
    const a = 3 * required(indices[i]), b = 3 * required(indices[i + 1]), c = 3 * required(indices[i + 2]);
    const za = required(v[a + 2]), zb = required(v[b + 2]), zc = required(v[c + 2]);
    const min = Math.min(za, zb, zc), max = Math.max(za, zb, zc);
    if (max <= lo || min >= hi) continue;
    let polygon = [a, b, c].map(point);
    if (min < lo) polygon = clip(polygon, lo, 1);
    if (max > hi) polygon = clip(polygon, hi, -1);
    let positive = true, negative = true;
    let [x, y] = required(polygon.at(-1));
    for (const [u, w] of polygon) {
      const cross = x * w - y * u;
      positive &&= cross > 0;
      negative &&= cross < 0;
      const dx = u - x, dy = w - y, len = dx * dx + dy * dy;
      const t = len ? Math.min(1, Math.max(0, -(x * dx + y * dy) / len)) : 0;
      best = Math.min(best, (x + t * dx) ** 2 + (y + t * dy) ** 2);
      x = u; y = w;
    }
    if (positive || negative) return 0;
  }
  return Math.sqrt(best);
}

// Conservative outer envelope of the cartridge in every angular position,
// across the full stroke. Loading is centred, before the plug or liner.
/** @param {readonly Mesh[]} pieces @param {FitPlan} d */
export function auditTravel(pieces, d) {
  const { travel, loading } = d.assemblyFit;
  if (!travel) return;
  const body = required(pieces.find(part => part.id === 'body'));
  const cart = required(pieces.find(part => part.id === 'cartridge'));
  const lower = (d.ringStart ?? 0) + travel.low;
  const upper = (d.gridStart ?? 0) + d.p.height + travel.high;
  const eps = Math.max(1, required(d.pocketRadius)) * 2 ** -21;
  let radius = 0;
  for (let i = 0; i < cart.positions.length; i += 3) {
    const v = cart.positions;
    radius = Math.max(radius, Math.hypot(required(v[i]), required(v[i + 1])));
    if (required(v[i + 2]) < Math.fround(d.ringStart ?? 0) || required(v[i + 2]) > Math.fround((d.gridStart ?? 0) + d.p.height))
      throw new ParameterError('error.cartStroke', cartridgeFields);
  }
  for (const part of pieces) {
    if (part === cart) continue;
    if (boreRadius(part, lower, upper) + eps < radius + travel.radial)
      throw new ParameterError('error.cartStroke', cartridgeFields);
  }
  const r = required(loading).back ? boreRadius(body, required(d.minZ), lower) : boreRadius(body, upper, required(d.bodyFront));
  if (r + eps < radius) throw new ParameterError('error.loadingPath', cartridgeFields,
    { diameter: 2 * radius, passage: 2 * r, excess: 2 * (radius - r) });
}
