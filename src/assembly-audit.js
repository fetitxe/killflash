import { ParameterError } from './validation.js';
import { outside } from './limits.js';
import { seatDiameter, sleeveLimits } from './mount-checks.js';

// Reference surfaces are not printable solids. Check straight loading through
// the rigid envelope before adding an optional flexible liner or O-rings.
export function assemblyFit(d) {
  const { p, cos, oRings, thread } = d;
  const fit = {};
  if (thread) fit.thread = { turns: thread.turns, lead: thread.lead, overlap: thread.crestOverlap };
  else if (p.mountLength) {
    const z = -p.mountLength, h = p.chamfer;
    const insert = p.mode === 'insert';
    const seat = seatDiameter(p);
    const entry = insert ? 2 * Math.max(d.outerAt(z) - h, d.outerAt(z + h))
      : 2 * cos * Math.min(d.innerAt(z) + h, d.innerAt(z + h));
    fit.entry = (insert ? seat - entry : entry - seat) / 2;
  }
  const seatZ = p.stop === 'none' ? 0 : -p.stopPosition;
  const seat = seatDiameter(p);
  if (p.stop === 'flange' || (p.mode === 'insert' && p.construction === 'retainer'))
    fit.flange = (d.outerAt(seatZ) + p.flangeWidth) * cos - seat / 2 - (thread ? p.threadDepth : 0);
  if (p.stop === 'shoulder')
    fit.shoulder = seat / 2 - (thread ? p.threadDepth : 0) - p.stopOpening / (2 * cos);
  if (oRings) fit.land = Math.min(...oRings.lands);
  if (p.mode === 'slotted') {
    fit.bandMargin = Math.min(p.clampPosition - p.chamfer,
      p.slotLength - p.slotWidth / 2 - p.clampPosition - p.clampWidth);
  }
  if (p.mode === 'sleeve' && d.sleeveTransit > 0) fit.transit = d.sleeveTransit;
  if (p.construction === 'integral') return fit;

  const back = p.construction === 'visor';
  const diameter = 2 * d.cartridgeRadius;
  const pocket = 2 * d.pocketRadius * cos;
  let passage = pocket;
  if (back && p.mode !== 'insert') {
    // At a linear taper the minimum is at an endpoint or at the end of
    // the bevel. A female thread must clear the smallest crest circle.
    const z = -p.mountLength;
    passage = thread ? Math.min(thread.minorA, thread.minorB) :
      2 * cos * Math.min(d.innerAt(z) + p.chamfer, d.innerAt(z + p.chamfer), d.innerAt(0));
    if (outside('cartDiameter', diameter, '≤', passage, diameter > passage + 1e-8))
      throw new ParameterError('error.loadingPath',
        ['cartDiameter', 'cartridgeClearance', 'diameter', 'diameterEnd', 'chamfer', 'clearance'],
        { diameter, passage, excess: diameter - passage });
  }
  const axial = p.cartridgeAxialPlay, radial = p.cartridgeClearance / 2;
  const low = back ? -axial / 2 : 0;
  // This displacement clears the inscribed polygon in any angular
  // orientation. The larger drift used for bearing checks is not travel.
  fit.travel = { radial, low, high: low + axial };
  fit.loading = { back, diameter, passage, radial: Math.max(0, (passage - diameter) / 2) };
  if (back && p.mode === 'sleeve') {
    fit.loading.linerGap = (sleeveLimits(p, d, d.ribs).minimum - diameter) / 2;
    fit.loading.first = fit.loading.linerGap <= 0 ? 'sleeve' : null;
  }
  if (back && oRings && !oRings.external) {
    fit.loading.ringGap = (oRings.passage - diameter) / 2;
    fit.loading.first = oRings.cartridgeFirst ? 'rings' : null;
  }
  if (!back) {
    fit.plug = { straight: p.retainerLength - p.retainerChamfer,
      entry: (d.pocketRadius - d.plugRadius + p.retainerChamfer) * cos };
  }
  return fit;
}

// Original cartridge test threshold, in mm³. Coordinate slack is only for
// Float32 conversion of the STL vertices, never a design allowance.
const VOLUME_EPS = 1e-6;
const collisionFields = {
  plug: ['retainerLength', 'retainerChamfer', 'retainerInterference', 'cartridgeBodyWall'],
  liner: ['outerFit', 'sleeveFrontGap', 'sleeveThickness', 'stopPosition'],
  cartridge: ['cartridgeClearance', 'cartridgeAxialPlay', 'gridStandOff', 'cartDiameter', 'cartridgeRim'],
};

function permittedBand(d, kind, overlap) {
  const { p, cos } = d;
  const plug = kind === 'plug';
  const min = plug ? d.retainerZ : -p.mountLength;
  const max = plug ? d.bodyFront : -p.sleeveFrontGap;
  const mesh = overlap.getMesh(), v = mesh.vertProperties;
  const sector = 2 * Math.PI / p.segments;
  const faces = mesh.triVerts;
  const seat = plug ? max : min;
  const zEps = Math.max(1, Math.abs(min), Math.abs(max)) * 2 ** -21;
  const coplanar = new Set();
  for (let i = 0; i < v.length; i += mesh.numProp) {
    const x = v[i], y = v[i + 1], z = v[i + 2];
    // Support function of the actual regular polygon, measured across flats.
    const normal = (Math.floor(Math.atan2(y, x) / sector) + 0.5) * sector;
    const r = x * Math.cos(normal) + y * Math.sin(normal);
    const bore = d.fitAt(z) / 2;
    const inner = plug ? d.pocketRadius * cos : bore + Math.max(0, min + p.chamfer - z) * cos;
    const outer = plug ? (d.plugRadius - Math.max(0, min + p.retainerChamfer - z)) * cos
      : bore - p.outerFit / 2;
    const eps = Math.max(1, Math.abs(r)) * 2 ** -21;
    if (z < min - zEps || z > max + zEps || r < inner - eps - zEps) return false;
    if (r <= outer + eps) continue;
    // The Boolean may include coplanar remnants of the cap or liner lip.
    // An outlying vertex is harmless only if ALL incident faces lie flat
    // on that seating plane. Even a shallow tilted face is a collision.
    if (Math.abs(z - seat) > zEps) return false;
    coplanar.add(i / mesh.numProp);
  }
  if (!coplanar.size) return true;
  for (let j = 0; j < faces.length; j += 3) {
    if (!coplanar.has(faces[j]) && !coplanar.has(faces[j + 1]) && !coplanar.has(faces[j + 2])) continue;
    for (let k = j; k < j + 3; k++)
      if (Math.abs(v[faces[k] * mesh.numProp + 2] - seat) > zEps) return false;
  }
  return true;
}

// Clip each face to the open Z interval of a swept cylinder. The closest
// projected point need not be a mesh vertex (e.g. the centre of a flat).
function clip(vertices, z, sign) {
  const out = [];
  let a = vertices.at(-1);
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

function boreRadius({ positions: v, indices }, start, end) {
  const lo = Math.fround(start), hi = Math.fround(end);
  if (lo >= hi) return Infinity;
  let best = Infinity;
  for (let i = 0; i < indices.length; i += 3) {
    const a = 3 * indices[i], b = 3 * indices[i + 1], c = 3 * indices[i + 2];
    const min = Math.min(v[a + 2], v[b + 2], v[c + 2]), max = Math.max(v[a + 2], v[b + 2], v[c + 2]);
    if (max <= lo || min >= hi) continue;
    let polygon = [a, b, c].map(j => [v[j], v[j + 1], v[j + 2]]);
    if (min < lo) polygon = clip(polygon, lo, 1);
    if (max > hi) polygon = clip(polygon, hi, -1);
    let positive = true, negative = true;
    let [x, y] = polygon.at(-1);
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
export function auditTravel(pieces, d) {
  const { travel, loading } = d.assemblyFit;
  if (!travel) return;
  const body = pieces.find(part => part.id === 'body');
  const cart = pieces.find(part => part.id === 'cartridge');
  const lower = (d.ringStart ?? 0) + travel.low;
  const upper = (d.gridStart ?? 0) + d.p.height + travel.high;
  const eps = Math.max(1, d.pocketRadius) * 2 ** -21;
  let radius = 0;
  for (let i = 0; i < cart.positions.length; i += 3) {
    const v = cart.positions;
    radius = Math.max(radius, Math.hypot(v[i], v[i + 1]));
    if (v[i + 2] < Math.fround(d.ringStart ?? 0) || v[i + 2] > Math.fround((d.gridStart ?? 0) + d.p.height))
      throw new ParameterError('error.cartStroke', collisionFields.cartridge);
  }
  for (const part of pieces) {
    if (part === cart) continue;
    if (boreRadius(part, lower, upper) + eps < radius + travel.radial)
      throw new ParameterError('error.cartStroke', collisionFields.cartridge);
  }
  const r = loading.back ? boreRadius(body, d.minZ, lower) : boreRadius(body, upper, d.bodyFront);
  if (r + eps < radius) throw new ParameterError('error.loadingPath', collisionFields.cartridge,
    { diameter: 2 * radius, passage: 2 * r, excess: 2 * (radius - r) });
}

// Reconstruct the exported Float32 triangles independently of the original
// CSG tree. Audit model and coupon separately, never mesh them together.
export function auditPairs(wasm, pieces, d) {
  const pairs = [];
  if (pieces.length < 2) return pairs;
  const solids = [];
  try {
    for (const { positions, indices } of pieces) {
      const solid = new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: positions, triVerts: indices }));
      solids.push(solid);
      if (solid.status() !== 'NoError' || solid.isEmpty()) throw new ParameterError('error.auditMesh');
    }
    for (let i = 0; i < solids.length; i++) for (let j = i + 1; j < solids.length; j++) {
      const ids = [pieces[i].id, pieces[j].id];
      const plug = ids.includes('body') && ids.includes('retainer');
      const liner = ids.includes('body') && ids.includes('sleeve');
      const kind = plug ? 'plug' : liner ? 'liner' : ids.includes('cartridge') ? 'cartridge' : 'separate';
      const allowed = plug ? d.p.retainerInterference > 0 :
        liner && d.p.interference && d.p.outerFit < 0;
      const overlap = solids[i].intersect(solids[j]);
      try {
        if (overlap.status() !== 'NoError') throw new ParameterError('error.auditMesh');
        const volume = Math.abs(overlap.volume());
        if (!Number.isFinite(volume)) throw new ParameterError('error.auditMesh');
        if (volume > VOLUME_EPS && (!allowed || !permittedBand(d, kind, overlap))) {
          const code = plug ? 'error.plugZone' : liner ? 'error.sleeveCollision' :
            kind === 'cartridge' ? 'error.cartridgeCollision' : 'error.adapterCollision';
          throw new ParameterError(code, collisionFields[kind] ?? ['sleeveFrontGap', 'retainerLength'], { volume });
        }
        if (plug && allowed && !(volume > 0))
          throw new ParameterError('error.plugMissing', collisionFields.plug);
        const interference = allowed && volume > 0;
        pairs.push({ ids, kind, interference, volume: interference ? volume : 0 });
      } finally { overlap.delete(); }
    }
    return pairs;
  } finally { for (const solid of solids.reverse()) solid.delete(); }
}

export function auditAssembly(wasm, d, model) {
  const components = auditPairs(wasm, model.components, d);
  const coupons = auditPairs(wasm, model.coupons, d);
  auditTravel(model.components, d);
  auditTravel(model.coupons, d);
  return { ...model, audit: { ...d.assemblyFit, components, coupons } };
}
