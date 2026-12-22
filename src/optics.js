import { positiveSection, polygonsOf } from './sections.js';
import { clipPolygon, polygonArea } from './geometry.js';

const radians = Math.PI / 180;
const direction = (d, angle) => [d * Math.cos(angle * radians), d * Math.sin(angle * radians)];

// Keep all areas on XY at the FRONT of the honeycomb, in the moving grid's
// frame. A ray travelling towards -Z advances along the selected azimuth.
export function opticalInput({ parameters, components, dimensions, reference, grid, audit }) {
  return { parameters, dimensions, reference, grid, travel: audit.travel,
    components: components.map(({ id, positions, indices }) => ({ id, positions, indices })) };
}

export function opticalOffset(travel, { radial = 0, direction: bearing = 0, axial = 0 }) {
  if (!travel) return { x: 0, y: 0, z: 0 };
  if (![radial, axial, bearing].every(Number.isFinite) || radial < 0 || radial > 100 ||
      axial < (travel.low < 0 ? -100 : 0) || axial > 100) throw new RangeError('travel');
  const [x, y] = direction(travel.radial * radial / 100, bearing);
  const z = (axial < 0 ? -travel.low : travel.high) * axial / 100;
  return { x, y, z };
}

// Each clipped cell is convex. Both ends of the ray must be in the SAME
// cell. Intersecting two images of the entire grid would let it cross walls.
export function throughCell(cell, dx, dy) {
  if (!dx && !dy) return cell;
  const limits = cell.map(([x, y], i) => {
    const [u, v] = cell[(i + 1) % cell.length];
    const nx = v - y, ny = x - u;
    return [nx, ny, nx * (x - dx) + ny * (y - dy)];
  });
  return clipPolygon(cell, limits);
}

function cellIndex(grid, radius) {
  // A slot or a thread can split one visible cell into several polygons.
  // Map each fragment back to its original convex cell before counting.
  const columns = Array.from({ length: Math.ceil(Math.sqrt(grid.length)) || 1 }, () => []);
  const index = x => Math.max(0, Math.min(columns.length - 1, Math.floor((x / radius + 1) * columns.length / 2)));
  grid.forEach((points, id) => {
    const min = Math.min(...points.map(p => p[0])), max = Math.max(...points.map(p => p[0]));
    const cell = { points, id, min, max };
    for (let i = index(min); i <= index(max); i++) columns[i].push(cell);
  });
  return x => columns[index(x)];
}

function countHidden(candidates, total, polygons) {
  const visible = new Set();
  for (const poly of polygons) {
    if (polygonArea(poly) <= 0) continue;
    const x = poly.reduce((sum, p) => sum + p[0], 0) / poly.length;
    const y = poly.reduce((sum, p) => sum + p[1], 0) / poly.length;
    const cell = candidates(x).find(({ points, min, max }) => x >= min && x <= max &&
      points.every(([a, b], i) => {
        const [u, v] = points[(i + 1) % points.length];
        return (u - a) * (y - b) >= (v - b) * (x - a) - 1e-8;
      }));
    if (cell) visible.add(cell.id);
  }
  return total - visible.size;
}

// Attribute the removed region to features of the actual mesh. Only faces
// facing the incident rays cast an entry shadow. Use the complete solid's
// projection for the total, including fillets, runout and slotted walls.
function featureMasks(wasm, model, part, projection, own) {
  const { parameters: p, dimensions: d } = model;
  const liner = part.id === 'sleeve';
  if (liner ? !d.ribs : part.id !== 'body') return [];
  const zones = [];
  if (liner) {
    for (const center of d.ribs.centers) {
      const z = center - p.mountLength;
      zones.push(['ribs', z - p.ribWidth / 2, z + p.ribWidth / 2]);
    }
  } else {
    if (p.stop === 'shoulder') zones.push(['shoulder', -p.stopPosition, -p.stopPosition + p.stopThickness]);
    if (d.thread && !d.thread.male) zones.push(['thread', d.thread.start, d.thread.end]);
    if (p.construction !== 'retainer' && p.frameDepth)
      zones.push(['frame', (d.gridStart ?? 0) + p.height + (model.travel?.high ?? 0), Infinity]);
    if (p.construction === 'retainer') zones.push(['seat', d.supportZ, d.ringStart]);
  }
  if (!zones.length) return [];
  const { positions: v, indices } = part;
  const regions = new Map(zones.map(([key]) => [key, []])), points = [];
  const project = j => {
    const i = j * 3;
    return points[j] ??= [v[i] + v[i + 2] * projection[8] + projection[12],
      v[i + 1] + v[i + 2] * projection[9] + projection[13]];
  };
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    const z = (v[3 * a + 2] + v[3 * b + 2] + v[3 * c + 2]) / 3;
    const zone = zones.find(([, start, end]) => z >= Math.fround(start) && z <= Math.fround(end));
    if (!zone) continue;
    const triangle = [project(a), project(b), project(c)];
    if (polygonArea(triangle) <= 0) continue;
    regions.get(zone[0]).push(triangle);
  }
  return [...regions].filter(([, triangles]) => triangles.length)
    .map(([key, triangles]) => [key, own(positiveSection(wasm, triangles))]);
}

// The worker owns these immutable solids for one optical inspection. Neither
// their projection nor the cart translation modifies the STL buffers.
export function createOpticalAudit(wasm, model) {
  const { grid, parameters: p, reference, dimensions: d } = model;
  const solids = [];
  const dispose = () => { while (solids.length) solids.pop().solid.delete(); };
  const aperture = p.segments * grid.radius ** 2 * Math.sin(2 * Math.PI / p.segments) / 2;
  // Use the same coordinates as the exported faces. Mixing double-precision
  // cutters and Float32 triangles produces artificial slivers at every wall.
  const holes = grid.holes.map(poly => poly.map(([x, y]) => [Math.fround(x), Math.fround(y)]));
  const open = holes.reduce((area, poly) => area + polygonArea(poly), 0);
  const candidates = cellIndex(holes, grid.radius);
  const tip = Math.fround((d.gridStart ?? 0) + p.height);
  const depth = tip - Math.fround(d.gridStart ?? 0);
  const cutoff = Math.atan2(2 * p.hexSize / Math.sqrt(3), depth) / radians;
  try {
    for (const part of model.components) {
      const solid = new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: part.positions, triVerts: part.indices }));
      solids.push({ ...part, solid });
      if (solid.status() !== 'NoError' || solid.isEmpty()) throw new Error('mesh');
    }
  } catch (e) { dispose(); throw e; }

  function measure(options = {}, detailed = true, attributeLosses = true) {
    const { angle = 0, azimuth = 0 } = options;
    if (!(angle >= 0 && angle < 90) || !Number.isFinite(azimuth)) throw new RangeError('angle');
    const offset = opticalOffset(model.travel, options);
    const [u, v] = direction(Math.tan(angle * radians), azimuth);
    const shift = z => [(z - tip - offset.z) * u - offset.x, (z - tip - offset.z) * v - offset.y];
    const rim = reference && { center: shift(reference.z), radius: reference.innerRadius };
    const cells = angle >= cutoff ? [] : holes.map(h => throughCell(h, depth * u, depth * v))
      .filter(poly => poly.length >= 3 && polygonArea(poly) > 1e-12);
    const handles = [], losses = [];
    const own = obj => { handles.push(obj); return obj; };
    try {
      let clear = cells.length && own(positiveSection(wasm, cells));
      const angular = angle ? Math.min(open, clear ? clear.area() : 0) : open;
      const epsilon = 1e-8 * open;
      // Subtract each obstacle once. Values are incremental in this order;
      // overlapping shadows never sum to more than the obscured region.
      if (rim && clear && !clear.isEmpty()) {
        const disk = own(own(wasm.CrossSection.circle(rim.radius, 4096)).translate(rim.center));
        const next = own(clear.intersect(disk));
        if (detailed && attributeLosses && clear.area() - next.area() > epsilon)
          losses.push({ key: 'rim', area: clear.area() - next.area() });
        clear = next;
      }
      for (const part of solids) {
        if (!clear || clear.isEmpty()) break;
        const cart = part.id === 'cartridge';
        if (cart && !p.gridStandOff) continue;
        if (part.id === 'body' && p.construction === 'integral' && !p.frameDepth && !p.mountLength) continue;
        const [x, y] = cart ? [-tip * u, -tip * v] : shift(0);
        const projection = [1, 0, 0, 0, 0, 1, 0, 0, u, v, 1, 0, x, y, 0, 1];
        const projected = own(own(part.solid.transform(projection)).project());
        const next = own(clear.subtract(projected));
        if (detailed && attributeLosses && clear.area() - next.area() > epsilon) {
          let removed = own(clear.intersect(projected));
          for (const [key, mask] of featureMasks(wasm, model, part, projection, own)) {
            const rest = own(removed.subtract(mask));
            const area = removed.area() - rest.area();
            if (area > epsilon) losses.push({ key, area });
            removed = rest;
          }
          if (removed.area() > epsilon) losses.push({ key: part.id, area: removed.area() });
        }
        clear = next;
      }
      const net = clear ? Math.min(angular, Math.max(0, clear.area())) : 0;
      if (![net, angular, open, aperture].every(Number.isFinite)) throw new Error('area');
      if (!detailed) return { angle, net, angular };
      const visible = clear ? polygonsOf(clear) : [];
      return { angle, azimuth, offset, aperture, open, angular, net, web: aperture - open,
        extra: angular - net, rim, losses, visible, cells, hidden: countHidden(candidates, holes.length, visible),
        gridHidden: grid.holes.length - cells.length, partial: grid.partial, total: grid.holes.length,
        rimArea: rim ? Math.PI * rim.radius ** 2 : null };
    } finally { for (const h of handles.reverse()) h.delete(); }
  }
  function curve(options) {
    // At the longest hexagonal chord no cell can transmit a finite area.
    // This is a geometric upper bound, not a predicted field of view.
    return Array.from({ length: 17 }, (_, i) =>
      measure({ ...options, angle: Math.min(89.999999999, cutoff * i / 16) }, false));
  }
  return { measure, curve, dispose, cutoff };
}
