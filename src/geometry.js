import { ParameterError } from './validation.js';
/** Pure geometry in millimetres. Independent of the DOM, Three.js and Blender. */
export const DEFAULTS = Object.freeze({ hexSize: 3, diameter: 40, height: 8, wall: 0.6, rim: 1.2, clearance: 0.2, rotation: 0, segments: 192 });
export const LIMITS = Object.freeze({ hexSize: [0.5, 25], diameter: [5, 150], height: [0.5, 50], wall: [0.2, 5], rim: [0.3, 10], clearance: [0, 3], rotation: [-180, 180] });
export const MAX_CANDIDATES = 12000;
export const MAX_CELLS = 2000;
const LABELS = { hexSize: 'Abertura del hexágono', diameter: 'Diámetro del alojamiento', height: 'Altura', wall: 'Pared de celda', rim: 'Pared exterior', clearance: 'Holgura', rotation: 'Rotación' };

export function validateParameters(input, { maxDiameter = 150 } = {}) {
  const p = {};
  for (const [key, [min, limit]] of Object.entries(LIMITS)) {
    const max = key === 'diameter' ? maxDiameter : limit;
    const value = input[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
      throw new ParameterError(`${LABELS[key]}: introduce un número entre ${min} y ${max}.`, [key]);
    }
    p[key] = value;
  }
  if (![96, 192, 384].includes(input.segments)) throw new ParameterError('Resolución del contorno no válida.', ['segments']);
  p.segments = input.segments;
  const radius = (p.diameter - p.clearance) / 2;
  // Inscribed inner cutter preserves at least rim at the outer polygon's flats.
  const innerRadius = radius * Math.cos(Math.PI / p.segments) - p.rim;
  if (innerRadius <= 0 || p.hexSize >= 2 * innerRadius * Math.cos(Math.PI / p.segments)) {
    throw new ParameterError('El diámetro y la pared exterior no dejan espacio para una celda central completa.', ['hexSize', 'rim', 'diameter', 'clearance']);
  }
  const side = p.hexSize / Math.sqrt(3);
  const pitchSide = (p.hexSize + p.wall) / Math.sqrt(3);
  const reach = Math.ceil((innerRadius + side) / (1.5 * pitchSide)) + 1;
  if ((2 * reach + 1) ** 2 > MAX_CANDIDATES) throw new ParameterError('Demasiadas celdas: aumenta la abertura o reduce el diámetro.', ['hexSize', 'diameter', 'wall']);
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

export function createSection(input, options) {
  const p = validateParameters(input, options);
  if (input.openingRadius !== undefined) {
    if (!Number.isFinite(input.openingRadius) || input.openingRadius <= 0 || input.openingRadius > p.innerRadius + 1e-7) throw new ParameterError('El paso óptico no cabe en el marco.', ['opticalDiameter', 'rim']);
    p.innerRadius = input.openingRadius;
  }
  const outer = [], limits = [], holes = [];
  let closedResiduals = 0;
  for (let i = 0; i < p.segments; i++) {
    const a = 2 * Math.PI * i / p.segments;
    const b = 2 * Math.PI * (i + 0.5) / p.segments;
    outer.push([p.radius * Math.cos(a), p.radius * Math.sin(a)]);
    limits.push([Math.cos(b), Math.sin(b), p.innerRadius * Math.cos(Math.PI / p.segments)]);
  }
  const side = p.hexSize / Math.sqrt(3);
  const pitch = p.hexSize + p.wall;
  const pitchSide = pitch / Math.sqrt(3);
  const angle = p.rotation * Math.PI / 180;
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
        else holes.push(clipped);
      }
      if (holes.length > MAX_CELLS) throw new ParameterError(`El límite es ${MAX_CELLS} aberturas; aumenta su tamaño.`, ['hexSize', 'diameter', 'wall']);
    }
  }
  if (!holes.length) throw new ParameterError('No se han generado aberturas.', ['hexSize', 'opticalDiameter', 'rim']);
  return { p, outer, holes, closedResiduals };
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
    const contour = own(new wasm.CrossSection([outer], 'Positive'));
    const openings = own(new wasm.CrossSection(holes, 'Positive'));
    const section = own(contour.subtract(openings));
    const solid = own(section.extrude(p.height));
    if (solid.status() !== 'NoError' || solid.isEmpty()) throw new Error('El motor no ha podido crear una malla válida. Cambia las medidas.');
    const mesh = solid.getMesh();
    const positions = new Float32Array(mesh.numVert * 3);
    for (let i = 0; i < mesh.numVert; i++) {
      positions.set(mesh.vertProperties.subarray(i * mesh.numProp, i * mesh.numProp + 3), i * 3);
    }
    const indices = new Uint32Array(mesh.triVerts);
    const volume = validateMesh(positions, indices);
    const theoreticalVolume = (polygonArea(outer) - holes.reduce((a, h) => a + polygonArea(h), 0)) * p.height;
    if (Math.abs(volume - theoreticalVolume) > Math.max(0.01, theoreticalVolume * 1e-4)) {
      throw new Error('La geometría resultante no coincide con la sección calculada.');
    }
    return { positions, indices, stats: { diameter: 2 * p.radius, height: p.height, cells: holes.length, volume, triangles: indices.length / 3 }, parameters: { ...input } };
  } finally {
    for (const obj of allocated.reverse()) obj.delete();
  }
}

/** Independent checks on the exact float32 data exported to STL. */
export function validateMesh(positions, indices) {
  if (!positions.length || indices.length % 3 || !indices.length) throw new Error('Malla vacía o incompleta.');
  if (!positions.every(Number.isFinite)) throw new Error('La malla contiene coordenadas no finitas.');
  const edges = new Map(), adjacency = Array.from({ length: positions.length / 3 }, () => []);
  let volume = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const ids = [indices[t], indices[t + 1], indices[t + 2]];
    if (new Set(ids).size !== 3 || ids.some(i => i >= adjacency.length)) throw new Error('Triángulo no válido.');
    const a = ids.map(i => Array.from(positions.subarray(i * 3, i * 3 + 3)));
    const ab = a[1].map((v, k) => v - a[0][k]), ac = a[2].map((v, k) => v - a[0][k]);
    const cross = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    if (Math.hypot(...cross) <= 1e-12) throw new Error('Triángulo degenerado; modifica ligeramente las dimensiones.');
    volume += (a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) + a[0][1] * (a[1][2] * a[2][0] - a[1][0] * a[2][2]) + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0])) / 6;
    for (let j = 0; j < 3; j++) {
      const u = ids[j], v = ids[(j + 1) % 3], key = `${Math.min(u, v)},${Math.max(u, v)}`;
      const edge = edges.get(key) ?? { count: 0, direction: 0 };
      edge.count++;
      edge.direction += u < v ? 1 : -1;
      edges.set(key, edge);
      adjacency[u].push(v);
      adjacency[v].push(u);
    }
  }
  if ([...edges.values()].some(e => e.count !== 2 || e.direction !== 0)) throw new Error('La malla no forma una superficie cerrada y orientada.');
  const visited = new Set([0]), stack = [0];
  while (stack.length) {
    for (const v of adjacency[stack.pop()]) if (!visited.has(v)) { visited.add(v); stack.push(v); }
  }
  if (visited.size !== adjacency.length || volume <= 0) throw new Error('El modelo debe ser un único sólido de volumen positivo.');
  return volume;
}
