/** @import { Mesh, Pair } from '../application/ports.js' */
import { ParameterError, required } from '../domain/resolution/validation.js';
/** @import { FitPlan, Intersections, Overlap } from './ports.js' */
import { componentIds } from '../domain/options.js';
import { cartridgeFields, auditTravel } from './travel.js';

// Original cartridge test threshold, in mm³. Coordinate slack is only for
// Float32 conversion of the STL vertices, never a design allowance.
const VOLUME_EPS = 1e-6;
const collisionFields = {
  plug: ['retainerLength', 'retainerChamfer', 'retainerInterference', 'cartridgeBodyWall'],
  liner: ['outerFit', 'sleeveFrontGap', 'sleeveThickness', 'stopPosition'],
  cartridge: cartridgeFields,
  separate: ['sleeveFrontGap', 'retainerLength'],
};

/** @param {FitPlan} d @param {Pair['kind']} kind @param {Overlap} mesh */
function permittedBand(d, kind, mesh) {
  const { p, cos } = d;
  const plug = kind === 'plug';
  const min = plug ? required(d.retainerZ) : -p.mountLength;
  const max = plug ? required(d.bodyFront) : -p.sleeveFrontGap;
  const v = mesh.vertProperties;
  const sector = 2 * Math.PI / p.segments;
  const faces = mesh.triVerts;
  const seat = plug ? max : min;
  const zEps = Math.max(1, Math.abs(min), Math.abs(max)) * 2 ** -21;
  const coplanar = new Set();
  for (let i = 0; i < v.length; i += mesh.numProp) {
    const x = required(v[i]), y = required(v[i + 1]), z = required(v[i + 2]);
    // Support function of the actual regular polygon, measured across flats.
    const normal = (Math.floor(Math.atan2(y, x) / sector) + 0.5) * sector;
    const r = x * Math.cos(normal) + y * Math.sin(normal);
    const bore = d.fitAt(z) / 2;
    const inner = plug ? required(d.pocketRadius) * cos : bore + Math.max(0, min + p.chamfer - z) * cos;
    const outer = plug ? (required(d.plugRadius) - Math.max(0, min + p.retainerChamfer - z)) * cos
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
    if (!coplanar.has(required(faces[j])) && !coplanar.has(required(faces[j + 1])) && !coplanar.has(required(faces[j + 2]))) continue;
    for (let k = j; k < j + 3; k++)
      if (Math.abs(required(v[required(faces[k]) * mesh.numProp + 2]) - seat) > zEps) return false;
  }
  return true;
}

/** @param {Intersections} intersect @param {readonly Mesh[]} pieces @param {FitPlan} d */
export function checkPairs(intersect, pieces, d) {
  /** @type {Pair[]} */
  const pairs = [];
  intersect(pieces, (ids, overlap) => {
    const { volume } = overlap;
    const plug = ids.includes('body') && ids.includes('retainer');
    const liner = ids.includes('body') && ids.includes('sleeve');
    const kind = plug ? 'plug' : liner ? 'liner' : ids.includes('cartridge') ? 'cartridge' : 'separate';
    const allowed = plug ? d.p.retainerInterference > 0 :
      liner && d.p.interference && d.p.outerFit < 0;
    if (volume > VOLUME_EPS && (!allowed || !permittedBand(d, kind, overlap.mesh()))) {
      const code = plug ? 'error.plugZone' : liner ? 'error.sleeveCollision' :
        kind === 'cartridge' ? 'error.cartridgeCollision' : 'error.adapterCollision';
      throw new ParameterError(code, collisionFields[kind], { volume });
    }
    if (plug && allowed && !(volume > 0))
      throw new ParameterError('error.plugMissing', collisionFields.plug);
    const interference = allowed && volume > 0;
    pairs.push({ ids, kind, interference, volume: interference ? volume : 0 });
  });
  return pairs;
}

/** @template {{components: readonly Mesh[], coupons: readonly Mesh[]}} T
 * @param {Intersections} intersect @param {FitPlan} d @param {T} model */
export function checkAssembly(intersect, d, model) {
  const ids = componentIds(d.p);
  for (const parts of [model.components, model.coupons]) {
    if (parts.length !== ids.length || parts.some((part, i) => part.id !== ids[i]))
      throw new ParameterError('error.auditMesh');
  }
  const components = checkPairs(intersect, model.components, d);
  const coupons = checkPairs(intersect, model.coupons, d);
  auditTravel(model.components, d);
  auditTravel(model.coupons, d);
  return { ...model, audit: { ...d.assemblyFit, components, coupons } };
}
