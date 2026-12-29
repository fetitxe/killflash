/** @import { ThreadPlan, Path } from './ports.js' */
import { ModelError, required } from '../domain/resolution/validation.js';
import { polygonArea } from './polygon.js';

// Revolve the profile once, replacing just the fitting face with a helical
// strip. Both boundaries share indices with the lathe, including the seam.
/** @param {ThreadPlan} d @param {Path} profile */
export function threadTriangles(d, profile) {
  const { p, thread: t, cos } = d;
  const n = p.segments, pitch = p.threadPitch, half = p.threadFlat / 2;
  const advance = (p.threadHand === 'right' ? 1 : -1) * t.lead / n;
  const root = t.male ? d.outerAt : d.innerAt;
  /** @type {number[]} */
  const xyz = [];
  /** @type {number[]} */
  const faces = [];
  /** @type {Path} */
  const trig = Array.from({ length: n }, (_, i) => [Math.cos(i * 2 * Math.PI / n), Math.sin(i * 2 * Math.PI / n)]);
  /** @param {number} i @param {number} radius @param {number} z */
  function vertex(i, radius, z) {
    const [x, y] = required(trig[i]);
    xyz.push(radius * x, radius * y, z);
    return xyz.length / 3 - 1;
  }
  /** @param {number} a @param {number} b @param {number} c */
  function triangle(a, b, c, reverse = false) {
    if (a !== b && b !== c && a !== c) faces.push(a, reverse ? c : b, reverse ? b : c);
  }
  const points = polygonArea(profile) < 0 ? [...profile].reverse() : profile;
  const rows = points.filter(([r, z], i) => {
    const [s, w] = required(points[(i + 1) % points.length]);
    return r !== s || z !== w;
  }).map(([r, z]) => ({ r, z, ids: r === 0 ? /** @type {number[]} */ (Array(n)).fill(vertex(0, 0, z)) : trig.map((_, i) => vertex(i, r, z)) }));

  // Sample all four corners per pitch, plus the two runout boundaries.
  // Never infer the profile from a fixed axial sampling interval.
  /** @param {number} i @param {typeof rows[number]} lower @param {typeof rows[number]} upper */
  function column(i, lower, upper) {
    const offset = (i * advance) % pitch;
    const zs = [t.start + p.threadRunout, t.end - p.threadRunout, t.end];
    const corners = [-half - t.flank, -half, half, half + t.flank];
    const first = Math.floor((t.start - offset) / pitch);
    const last = Math.ceil((t.end - offset) / pitch);
    for (let k = first; k <= last; k++) {
      for (const delta of corners) {
        const z = offset + k * pitch + delta;
        if (z > t.start && z < t.end) zs.push(z);
      }
    }
    const result = [{ id: required(lower.ids[i]), z: lower.z }];
    const eps = Math.max(1, p.mountLength) * 2 ** -23;
    for (const z of zs.sort((a, b) => a - b)) {
      if (z - required(result.at(-1)).z < eps || upper.z - z < eps) continue;
      const phase = z - offset;
      const distance = Math.abs(phase - Math.round(phase / pitch) * pitch);
      const high = Math.min(1, Math.max(0, (half + t.flank - distance) / t.flank));
      const ramp = Math.min(1, (z - t.start) / p.threadRunout, (t.end - z) / p.threadRunout);
      const relief = p.threadDepth * ramp * (t.male ? high : (high - 1) / cos);
      result.push({ id: vertex(i, root(z) + relief, z), z });
    }
    result.push({ id: required(upper.ids[i]), z: upper.z });
    return result;
  }

  let replaced = false;
  for (let j = 0; j < rows.length; j++) {
    const a = required(rows[j]), b = required(rows[(j + 1) % rows.length]);
    const [lower, upper] = t.male ? [a, b] : [b, a];
    if (lower.z === t.start && upper.z >= t.end && Math.abs(lower.r - root(lower.z)) < 1e-8 &&
        Math.abs(upper.r - root(upper.z)) < 1e-8) {
      if (replaced) throw new ModelError('error.threadSurface');
      replaced = true;
      const columns = trig.map((_, i) => column(i, lower, upper));
      for (let i = 0; i < n; i++) {
        const left = required(columns[i]), right = required(columns[(i + 1) % n]);
        // Merge in helical coordinates, even across 2π. Columns need not
        // have equal counts where a flank runs out at a fixed Z plane.
        let u = 0, v = 0;
        while (u + 1 < left.length || v + 1 < right.length) {
          const x = required(left[u]).id, y = required(right[v]).id;
          const stepLeft = v + 1 === right.length || (u + 1 < left.length && required(left[u + 1]).z <= required(right[v + 1]).z - advance);
          triangle(x, y, stepLeft ? required(left[++u]).id : required(right[++v]).id, !t.male);
        }
      }
    } else {
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n;
        triangle(required(a.ids[i]), required(a.ids[k]), required(b.ids[k]));
        triangle(required(a.ids[i]), required(b.ids[k]), required(b.ids[i]));
      }
    }
  }
  if (!replaced) throw new ModelError('error.threadSurface');
  return { positions: new Float32Array(xyz), indices: new Uint32Array(faces) };
}
