/** @import { Work, Checks } from './types.js' */
import { quiet } from './limits.js';
import { ParameterError } from './validation.js';
import { RIB_DEFAULTS } from '../defaults.js';
import { withRibs, crestFit } from '../options.js';

export { RIB_DEFAULTS };
export { withRibs, crestFit };

const STEPS = 16;
// Each meridian point generates N vertices and roughly 2N triangles.
const MAX_RIB_VERTICES = 120000;

/** @param {Work} p @param {Work} settings @param {number} cos @param {number} entrance @param {number} end @param {Checks} [ctx] */
export function solveSleeveRibs(p, settings, cos, entrance, end, ctx = quiet) {
  const { dimensions, outside, guide } = ctx;
  const { ribCount: n, ribHeight: h, ribWidth: w } = settings;
  dimensions(settings, 'ribHeight ribWidth');
  const limit = Math.floor(MAX_RIB_VERTICES / ((STEPS + 1) * p.segments));
  if (outside('ribCount', n, '≤', limit)) throw new ParameterError('error.ribBudget', ['ribCount', 'segments'], { limit });

  // x starts at the skirt mouth. The lip can carry part or all of the chamfer.
  const lower = Math.max(0, p.chamfer - (p.sleeveLip ? p.lipThickness : 0));
  const upper = p.mountLength - p.sleeveFrontGap;
  const gap = (upper - lower - n * w) / (n + 1);
  // The gaps at both ends and between ribs must all be positive.
  guide('ribCount', n, '≤', Math.ceil((upper - lower) / w) - 1);
  guide('mountLength', p.mountLength, '>', lower + p.sleeveFrontGap + n * w);
  guide('chamfer', p.chamfer, '<', upper - n * w + (p.sleeveLip ? p.lipThickness : 0));
  guide('sleeveFrontGap', p.sleeveFrontGap, '<', p.mountLength - lower - n * w);
  if (outside('ribWidth', w, '<', (upper - lower) / n, gap <= 0)) throw new ParameterError('error.ribSpace',
    ['ribWidth', 'ribCount', 'sleeveFrontGap', 'mountLength'], { available: upper - lower, required: n * w });

  const fit = crestFit(settings);
  const profile = [], centers = [];
  let minimum = Infinity, heightLimit = Infinity, previous = Math.fround(lower - p.mountLength);
  for (let i = 0; i < n; i++) {
    const start = lower + gap + i * (w + gap);
    centers.push(start + w / 2);
    for (let j = 0; j <= STEPS; j++) {
      const x = start + w * j / STEPS, z = x - p.mountLength;
      const bore = entrance + (end - entrance) * (x / p.mountLength);
      // Raised cosine, tangent to the nominal cylinder or cone at both ends.
      const factor = 1 - Math.cos(2 * Math.PI * j / STEPS);
      const diameter = bore - h * factor;
      if (factor > 0) heightLimit = Math.min(heightLimit, bore / factor);
      if (diameter <= 0) {
        outside('ribHeight', h, '<', heightLimit, true);
        throw new ParameterError('error.ribBore', ['ribHeight', 'innerFit', 'diameter', 'diameterEnd']);
      }
      if (Math.fround(z) <= previous || Math.fround(z) >= Math.fround(-p.sleeveFrontGap) ||
          (j === STEPS / 2 && Math.fround(diameter / (2 * cos)) === Math.fround(bore / (2 * cos))))
        throw new ParameterError('error.ribPrecision', ['ribHeight', 'ribWidth', 'ribCount', 'mountLength']);
      previous = Math.fround(z);
      minimum = Math.min(minimum, diameter);
      profile.push([diameter / (2 * cos), z]);
    }
  }
  guide('ribHeight', h, '<', heightLimit);
  if (!p.interference) guide('innerFit', p.innerFit, '≥', 2 * h);
  if (!p.interference && outside('ribHeight', h, '≤', p.innerFit / 2, fit < 0)) throw new ParameterError('error.ribInterference',
    ['interference', 'ribHeight', 'innerFit'], { amount: -fit });
  return { profile, dimensions: { centers, gap, fit, minimum } };
}
