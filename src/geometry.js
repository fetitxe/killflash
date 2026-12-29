import { withKernel } from './adapters/manifold.js';
import { gridVolume } from './kernel/polygon.js';
import { clipPolygon, polygonArea } from './domain/polygon.js';
export { clipPolygon, polygonArea };
export { validateMesh } from './kernel/mesh-validation.js';
import { ParameterError, ModelError } from './domain/resolution/validation.js';
import { MAX_CELLS, validateParameters } from './domain/resolution/grid.js';
export { DEFAULTS, MAX_CELLS, MAX_CANDIDATES, validateParameters } from './domain/resolution/grid.js';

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


export function generateMesh(wasm, input) {
  const section = createSection(input);
  const { p, outer, holes } = section;
  return withKernel(wasm, p, k => {
    const sheet = k.difference(k.cross([outer]), k.cross(holes));
    const { positions, indices, volume } = k.surface(k.extrude(sheet, p.height));
    const expected = gridVolume(section, p.height);
    if (Math.abs(volume - expected) > Math.max(0.01, expected * 1e-4))
      throw new ModelError('error.gridVolume');
    return { positions, indices, stats: { diameter: 2 * p.radius, height: p.height, cells: holes.length, volume, triangles: indices.length / 3 }, parameters: { ...input } };
  });
}
