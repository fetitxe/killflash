/** @import { OpticalInput, Mesh } from '../application/ports.js' */
/** @import { Feature, Matrix, Path, Point } from './ports.js' */
import { required } from '../domain/resolution/validation.js';
import { polygonArea } from '../domain/polygon.js';

// Attribute the removed region to features of the actual mesh. Only faces
// facing the incident rays cast an entry shadow. Use the complete solid's
// projection for the total, including fillets, runout and slotted walls.
/** @param {OpticalInput} model @param {Mesh} part @param {Matrix} projection
 * @returns {[Feature, Path[]][]} */
export function featureMasks(model, part, projection) {
  const { parameters: p, dimensions: d } = model;
  const liner = part.id === 'sleeve';
  if (liner ? !d.ribs : part.id !== 'body') return [];
  /** @type {[Feature, number, number][]} */
  const zones = [];
  if (liner) {
    for (const center of required(d.ribs).centers) {
      const z = center - p.mountLength;
      zones.push(['ribs', z - p.ribWidth / 2, z + p.ribWidth / 2]);
    }
  } else {
    if (p.stop === 'shoulder') zones.push(['shoulder', -p.stopPosition, -p.stopPosition + p.stopThickness]);
    if (d.thread && !d.thread.male) zones.push(['thread', d.thread.start, d.thread.end]);
    if (p.construction !== 'retainer' && p.frameDepth)
      zones.push(['frame', (d.gridStart ?? 0) + p.height + (model.travel?.high ?? 0), Infinity]);
    if (p.construction === 'retainer') zones.push(['seat', required(d.supportZ), required(d.ringStart)]);
  }
  if (!zones.length) return [];
  const { positions: v, indices } = part;
  /** @type {Map<Feature, Path[]>} */
  const regions = new Map(zones.map(([key]) => [key, []]));
  /** @type {Point[]} */
  const points = [];
  /** @param {number} j @returns {Point} */
  const project = j => {
    const i = j * 3;
    return points[j] ??= [required(v[i]) + required(v[i + 2]) * projection[8] + projection[12],
      required(v[i + 1]) + required(v[i + 2]) * projection[9] + projection[13]];
  };
  for (let i = 0; i < indices.length; i += 3) {
    const a = required(indices[i]), b = required(indices[i + 1]), c = required(indices[i + 2]);
    const z = (required(v[3 * a + 2]) + required(v[3 * b + 2]) + required(v[3 * c + 2])) / 3;
    const zone = zones.find(([, start, end]) => z >= Math.fround(start) && z <= Math.fround(end));
    if (!zone) continue;
    const triangle = [project(a), project(b), project(c)];
    if (polygonArea(triangle) <= 0) continue;
    required(regions.get(zone[0])).push(triangle);
  }
  return [...regions].filter(([, triangles]) => triangles.length);
}
