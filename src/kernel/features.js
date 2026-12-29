/** @import { BodyPlan, ThreadPlan, Solid, Kernel, Path } from './ports.js' */
import { required } from '../domain/resolution/validation.js';
import { SLOT_ARC_SEGMENTS } from '../domain/resolution/slots.js';
import { threadTriangles } from './thread.js';

/** @param {Kernel} k @param {BodyPlan} d @param {Path} path */
export function bodyOf(k, d, path) {
  return d.thread ? k.fromTriangles(threadTriangles(/** @type {ThreadPlan} */ (d), path)) : k.revolve(path);
}

/** @param {BodyPlan['oRings']} rings @returns {Path} */
export function grooveProfile(rings) {
  return rings?.grooves.flatMap(({ start, end, edges: [a, b] }) => /** @type {Path} */ ([
    [required(a).surface, start], [required(a).root, start], [required(b).root, end], [required(b).surface, end],
  ])) ?? [];
}

/** @param {BodyPlan['p']} p */
export function clampBand(p) {
  if (p.mode !== 'slotted' || !p.clampRecess) return { nodes: [], depth: () => 0 };
  const start = -p.mountLength + p.clampPosition, end = start + p.clampWidth;
  const ramp = Math.min(0.5, p.clampWidth / 4);
  return {
    nodes: [start, start + ramp, end - ramp, end],
    depth: /** @param {number} z */ z => p.clampRecess * Math.max(0, Math.min(1, (z - start) / ramp, (end - z) / ramp)),
  };
}

// Apply the same rounded openings to the body and its full-length fit sample.
/** @param {Kernel} k @param {BodyPlan} d @param {Solid[]} solids */
export function cutSlots(k, d, solids) {
  const { cross, extrude, subtract } = k;
  const { p } = d, z0 = -p.mountLength;
  const r = p.slotWidth / 2, end = z0 + p.slotLength - r;
  /** @type {Path} */
  const profile = [[-r, z0 - 1], [r, z0 - 1]];
  for (let i = 0; i <= SLOT_ARC_SEGMENTS; i++) {
    const angle = Math.PI * i / SLOT_ARC_SEGMENTS;
    profile.push([r * Math.cos(angle), end + r * Math.sin(angle)]);
  }
  const radial = extrude(cross([profile]), Math.max(d.outerAt(z0), d.outerAt(0)) + 2);
  const cutter = k.transform(radial, [0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1]);
  for (let i = 0; i < p.slotCount; i++) {
    const rotated = k.rotate(cutter, [0, 0, 360 * i / p.slotCount]);
    solids = solids.map(solid => subtract(solid, rotated));
  }
  return solids;
}

// In both constructions, the rear mouth is at -L and the front datum at Z=0.
// The lip extends behind the mouth. The inner profile already includes the ribs.
/** @param {BodyPlan} d @param {Kernel} k */
export function buildSleeve(d, k) {
  const { p, cos } = d;
  if (p.mode !== 'sleeve') return null;
  const entrance = required(d.sleeveInnerEntrance), end = required(d.sleeveInnerEnd);
  /** @param {number} z */
  const inner = z => {
    const u = (z + p.mountLength) / p.mountLength;
    return (entrance + (end - entrance) * u) / (2 * cos);
  };
  /** @param {number} z */
  const outer = z => inner(z) + p.sleeveThickness / cos;
  const a = -p.mountLength, b = -p.sleeveFrontGap;
  const start = p.sleeveLip ? a - p.lipThickness : a;
  const outside = [...(p.sleeveLip ? [[outer(a) + p.lipWidth, start], [outer(a) + p.lipWidth, a]] : []), [outer(a), a], [outer(b), b]];
  const nodes = [...new Set([start, a, Math.min(b, start + p.chamfer), b])].sort((x, y) => x - y);
  const inside = nodes.map(z => [inner(Math.max(a, z)) + Math.max(0, p.chamfer - (z - start)), z]);
  if (d.ribs) inside.splice(inside.length - 1, 0, ...d.ribs.profile);
  return k.revolve(/** @type {Path} */ ([...outside, ...inside.reverse()]));
}
