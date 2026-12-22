import { positiveSection, extrudeSection } from './sections.js';
import { outside } from './limits.js';
import { dimensions, ParameterError, ModelError } from './validation.js';
/** Pure geometry in millimetres. Independent of the DOM, Three.js and Blender. */
export const DEFAULTS = Object.freeze({ hexSize: 3, diameter: 40, height: 8, wall: 0.6, rim: 1.2, clearance: 0.2, rotation: 0, segments: 192 });
export const MAX_CANDIDATES = 12000;
export const MAX_CELLS = 2000;

export function validateParameters(input) {
  dimensions(input, 'hexSize diameter height wall rim');
  dimensions(input, 'clearance', 'nonnegative');
  dimensions(input, 'rotation', 'angle');
  const p = Object.fromEntries(Object.keys(DEFAULTS).map(key => [key, input[key]]));
  if (![96, 192, 384].includes(input.segments)) throw new ParameterError('error.segments', ['segments']);
  p.segments = input.segments;
  const radius = (p.diameter - p.clearance) / 2;
  // Inscribed inner cutter preserves at least rim at the outer polygon's flats.
  const innerRadius = radius * Math.cos(Math.PI / p.segments) - p.rim;
  const frame = input.construction && input.construction !== 'integral' ? 'cartridgeRim' : 'rim';
  if (outside(frame, p.rim, '<', radius * Math.cos(Math.PI / p.segments), innerRadius <= 0) ||
      outside('hexSize', p.hexSize, '<', 2 * innerRadius * Math.cos(Math.PI / p.segments))) {
    throw new ParameterError('error.gridSpace', ['hexSize', 'rim', 'diameter', 'clearance']);
  }
  const side = p.hexSize / Math.sqrt(3);
  const pitchSide = (p.hexSize + p.wall) / Math.sqrt(3);
  const crop = input.openingRadius ?? innerRadius;
  if (!Number.isFinite(crop) || crop <= 0) throw new ParameterError('error.apertureFrame', ['opticalDiameter', 'rim']);
  const reach = Math.ceil((Math.min(innerRadius, crop) + side) / (1.5 * pitchSide)) + 1;
  if ((2 * reach + 1) ** 2 > MAX_CANDIDATES) throw new ParameterError('error.candidates', ['hexSize', 'diameter', 'wall']);
  return { ...p, radius, innerRadius, reach };
}

export function polygonArea(poly) {
  return poly.reduce((sum, a, i) => {
    const b = poly[(i + 1) % poly.length];
    return sum + a[0] * b[1] - b[0] * a[1];
  }, 0) / 2;
}

export function clipPolygon(poly, limits) {
  for (const [nx, ny, d] of limits) {
    if (!poly.length) break;
    const output = [];
    let a = poly.at(-1);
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
  const clean = [];
  for (const point of poly) {
    if (!clean.length || Math.hypot(point[0] - clean.at(-1)[0], point[1] - clean.at(-1)[1]) > 1e-8) clean.push(point);
  }
  if (clean.length > 1 && Math.hypot(clean[0][0] - clean.at(-1)[0], clean[0][1] - clean.at(-1)[1]) < 1e-8) clean.pop();
  return clean;
}

export function createSection(input) {
  const p = validateParameters(input);
  if (input.openingRadius !== undefined) {
    if (!Number.isFinite(input.openingRadius) || input.openingRadius <= 0 || input.openingRadius > p.innerRadius + 1e-7) throw new ParameterError('error.apertureFrame', ['opticalDiameter', 'rim']);
    p.innerRadius = input.openingRadius;
  }
  const outer = [], limits = [], holes = [];
  let closedResiduals = 0, partialCells = 0;
  for (let i = 0; i < p.segments; i++) {
    const a = 2 * Math.PI * i / p.segments;
    const b = 2 * Math.PI * (i + 0.5) / p.segments;
    outer.push([p.radius * Math.cos(a), p.radius * Math.sin(a)]);
    limits.push([Math.cos(b), Math.sin(b), p.innerRadius * Math.cos(Math.PI / p.segments)]);
  }
  const side = p.hexSize / Math.sqrt(3);
  const pitch = p.hexSize + p.wall;
  const pitchSide = pitch / Math.sqrt(3);
  const angle = (p.rotation % 360) * Math.PI / 180;
  const co = Math.cos(angle), si = Math.sin(angle);
  for (let q = -p.reach; q <= p.reach; q++) {
    for (let r = -p.reach; r <= p.reach; r++) {
      const x = 1.5 * pitchSide * q, y = pitch * (r + q / 2);
      if (Math.hypot(x, y) > p.innerRadius + side) continue;
      const hex = Array.from({ length: 6 }, (_, i) => {
        const u = x + side * Math.cos(i * Math.PI / 3);
        const v = y + side * Math.sin(i * Math.PI / 3);
        return [co * u - si * v, si * u + co * v];
      });
      const clipped = clipPolygon(hex, limits);
      if (clipped.length >= 3 && polygonArea(clipped) > 1e-8) {
        const partial = polygonArea(clipped) < polygonArea(hex) - 1e-7;
        if (partial && input.perimeterPolicy === 'close' && minimumWidth(clipped) < input.residualWidth) closedResiduals++;
        else {
          if (partial) partialCells++;
          holes.push(clipped);
        }
      }
      if (holes.length > MAX_CELLS) throw new ParameterError('error.cellsLimit', ['hexSize', 'diameter', 'wall'], { limit: MAX_CELLS });
    }
  }
  if (!holes.length) throw new ParameterError('error.noApertures', ['hexSize', 'opticalDiameter', 'rim']);
  return { p, outer, holes, closedResiduals, partialCells };
}

/** Minimum caliper width of a convex aperture, in mm; not an area heuristic. */
export function minimumWidth(poly) {
  let width = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 1e-10) continue;
    const nx = -(b[1] - a[1]) / length, ny = (b[0] - a[0]) / length;
    const projections = poly.map(p => nx * p[0] + ny * p[1]);
    width = Math.min(width, Math.max(...projections) - Math.min(...projections));
  }
  return width;
}

/** Releases every Embind object, including temporary boolean operands. */
export function generateMesh(wasm, input) {
  const { p, outer, holes } = createSection(input);
  const allocated = [];
  const own = object => { allocated.push(object); return object; };
  try {
    const contour = own(positiveSection(wasm, [outer]));
    const openings = own(positiveSection(wasm, holes));
    const section = own(contour.subtract(openings));
    const solid = own(extrudeSection(wasm, section, p.height));
    if (solid.status() !== 'NoError' || solid.isEmpty()) throw new ModelError('error.meshKernel');
    const mesh = solid.getMesh();
    const positions = new Float32Array(mesh.numVert * 3);
    for (let i = 0; i < mesh.numVert; i++) {
      positions.set(mesh.vertProperties.subarray(i * mesh.numProp, i * mesh.numProp + 3), i * 3);
    }
    const indices = new Uint32Array(mesh.triVerts);
    const volume = validateMesh(positions, indices);
    const theoreticalVolume = (polygonArea(outer) - holes.reduce((a, h) => a + polygonArea(h), 0)) * p.height;
    if (Math.abs(volume - theoreticalVolume) > Math.max(0.01, theoreticalVolume * 1e-4)) {
      throw new ModelError('error.gridVolume');
    }
    return { positions, indices, stats: { diameter: 2 * p.radius, height: p.height, cells: holes.length, volume, triangles: indices.length / 3 }, parameters: { ...input } };
  } finally {
    for (const obj of allocated.reverse()) obj.delete();
  }
}

/** Independent checks on the exact float32 data exported to STL. */
export function validateMesh(positions, indices) {
  if (!positions.length || positions.length % 3 || indices.length % 3 || !indices.length) throw new ModelError('error.meshEmpty');
  if (!positions.every(Number.isFinite)) throw new ModelError('error.meshFinite');
  const vertices = positions.length / 3;
  const edges = new Map(), opposite = new Int32Array(indices.length).fill(-1);
  const next = i => i % 3 === 2 ? i - 2 : i + 1;
  let volume = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const x = indices[t], y = indices[t + 1], z = indices[t + 2];
    if (x === y || y === z || z === x || !Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z) ||
        x < 0 || y < 0 || z < 0 || x >= vertices || y >= vertices || z >= vertices)
      throw new ModelError('error.triangleInvalid');
    // Keep the same determinant and summation order without allocating
    // vertex arrays, edge vectors or a Set for every triangle.
    const a = x * 3, b = y * 3, c = z * 3;
    const ax = positions[a], ay = positions[a + 1], az = positions[a + 2];
    const bx = positions[b], by = positions[b + 1], bz = positions[b + 2];
    const cx = positions[c], cy = positions[c + 1], cz = positions[c + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) <= 1e-12)
      throw new ModelError('error.triangleDegenerate');
    volume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
    for (let i = t; i < t + 3; i++) {
      const u = indices[i], v = indices[next(i)];
      const key = Math.min(u, v) * vertices + Math.max(u, v);
      const other = edges.get(key);
      if (other === undefined) edges.set(key, i);
      else {
        if (opposite[other] !== -1 || indices[other] !== v) throw new ModelError('error.meshClosed');
        opposite[i] = other;
        opposite[other] = i;
      }
    }
  }
  if (opposite.includes(-1)) throw new ModelError('error.meshClosed');

  // Around each vertex, the outgoing half-edges must form exactly one
  // cycle. An edge-count check alone accepts two shells touching at a point.
  const seen = new Uint8Array(indices.length), used = new Uint8Array(vertices);
  for (let i = 0; i < indices.length; i++) {
    if (seen[i]) continue;
    if (used[indices[i]]) throw new ModelError('error.meshConnected');
    used[indices[i]] = 1;
    let j = i;
    do {
      seen[j] = 1;
      j = next(opposite[j]);
    } while (j !== i);
  }

  // Test connectivity across shared edges of faces, including all handles.
  const faces = indices.length / 3, stack = [0];
  seen.fill(0, 0, faces);
  seen[0] = 1;
  let count = 0;
  while (stack.length) {
    const t = 3 * stack.pop();
    count++;
    for (let i = t; i < t + 3; i++) {
      const face = Math.floor(opposite[i] / 3);
      if (!seen[face]) { seen[face] = 1; stack.push(face); }
    }
  }
  if (count !== faces || used.includes(0) || !Number.isFinite(volume) || volume <= 0)
    throw new ModelError('error.meshConnected');
  return volume;
}
