/** @import { Design } from '../contracts.js' */
import { resolveMatrix } from './selection.js';
/** @import { Work, Plan, Checks } from './types.js' */
import { quiet } from './limits.js';
import { assemblyFit } from './fit.js';
import { checkBearing, checkEntry, checkPrecision, faceLimit, lensClearance } from './mount-checks.js';
import { solveIntegrated } from './integrated.js';
import { ParameterError, required } from './validation.js';
import { solveCartridge } from './cartridge-solver.js';
import { solveORings, supportsORings } from './o-ring.js';
import { automaticMark } from './mark.js';
import { solveThread, checkThreadSeat } from './thread.js';
import { mountProfile } from './mount-profile.js';
import { VALUES } from '../options.js';

/** @param {Work} p @param {keyof Work} key @param {readonly string[]} values */
function choice(p, key, values) {
  const value = p[key];
  if (typeof value !== 'string' || !values.includes(value)) throw new ParameterError('error.choice', [key], { field: key });
}

/** The public v5 entry accepts a flat design. Units become nominal on
 * successful resolution. Work also carries derived and historical fields.
 * @param {Design} input @param {Checks} [ctx]
 * @returns {import('./types.js').ResolvedDesign}
 */
export function resolveDesign(input, ctx = quiet) {
  const working = /** @type {Work} */ (resolveMatrix(input));
  return /** @type {Plan & import('./types.js').ResolvedDesign} */ (resolveDimensions(working, ctx));
}

// v4 still uses design identifiers instead of the five selection axes.
/** @param {Readonly<Work>} input @param {Checks} [ctx] */
export function resolveV4(input, ctx = quiet) {
  return resolveDimensions({ ...input }, ctx);
}

/** @param {Work} p @param {Checks} ctx */
function resolveDimensions(p, ctx) {
  const { dimensions: check, outside, guide } = ctx;
  choice(p, 'oRingCount', supportsORings(p) ? VALUES.oRingCount : ['none']);
  if (outside('ribCount', p.ribCount, '≥', 0) || !Number.isSafeInteger(p.ribCount) || (p.mode !== 'sleeve' && p.ribCount !== 0))
    throw new ParameterError('error.ribCount', ['ribCount', 'design']);
  choice(p, 'calculation', p.construction !== 'integral' ? ['legacy', 'resolved', 'housing', 'extendedRing'] : ['legacy', 'resolved', 'housing']);
  choice(p, 'openingMode', VALUES.openingMode);
  choice(p, 'frontFace', VALUES.frontFace);
  if (p.construction === 'visor' && p.frontFace === 'flush')
    p.visorRimOuter = faceLimit(p);
  choice(p, 'chamferMode', VALUES.chamferMode); choice(p, 'slotSizing', VALUES.slotSizing);
  choice(p, 'clampSizing', VALUES.clampSizing); choice(p, 'shoulderSizing', VALUES.shoulderSizing);
  if (p.openingMode === 'custom') check(p, 'opticalDiameter');
  if (p.lensRecess !== null) check(p, 'lensRecess', p.calculation === 'legacy' ? 'signed' : 'nonnegative');
  else if (p.calculation !== 'legacy') guide('lensRecess', null, p.construction === 'integral' ? '>' : '≥', 0);
  const thread = solveThread(p, ctx);
  /** @type {Plan} */
  const d = p.construction !== 'integral' ? solveCartridge(p, ctx) : solveIntegrated(p, ctx);
  if (thread) {
    d.thread = thread;
    if (!thread.male) d.innerAt = mountProfile(d.p, 0, ctx).innerAt;
    checkThreadSeat(d, ctx);
  }
  checkAssembly(d, ctx);
  d.oRings = solveORings(d, ctx);
  d.assemblyFit = assemblyFit(d, ctx);
  placeMark(d);
  return d;
}

/** @param {Plan} d @param {Checks} ctx */
export function finishHistorical(d, ctx) {
  checkAssembly(d, ctx);
  d.assemblyFit = assemblyFit(d, ctx);
  return d;
}

/** @param {Plan} d @param {Checks} ctx */
function checkAssembly(d, ctx) {
  if (d.p.construction === 'integral') d.sleeveTransit = checkEntry(d.p, d, d.ribs ?? null, ctx);
  checkBearing(d, ctx);
  checkPrecision(d);
  d.lens = lensClearance(d);
  return d;
}

/** Select the widest interval without seats. Equal widths keep the first
 * interval in axial order, including the two separate faces at Z=0.
 * @param {number[]} edges
 */
function widestBand(edges) {
  let height = 0, center = 0;
  for (let i = 0; i < edges.length; i += 2) {
    const start = required(edges[i]), span = required(edges[i + 1]) - start;
    if (span > height) { height = span; center = start + span / 2; }
  }
  return { height, center };
}

/** @param {Plan} d */
function placeMark(d) {
  const { p, thread, oRings, cos } = d;
  const recessed = p.mode === 'insert' && p.construction === 'visor';
  if (!recessed && !oRings?.onRim) return;
  const bands = (oRings?.grooves ?? []).flatMap(g => [g.start, g.end]);
  const { height, center } = widestBand(recessed
    ? [thread?.end ?? required(d.minZ) + p.chamfer, ...bands, 0, 0, required(d.maxZ)]
    : [0, ...bands, p.height]);
  d.markZ = center;
  const radius = recessed
    ? Math.min(d.outerAt(center - height / 2), d.outerAt(center + height / 2))
    : d.outerAt(0);
  const openingRadius = recessed ? required(d.pocketRadius) : d.openingRadius;
  Object.assign(p, automaticMark({ height, radius, openingRadius, cos }));
}
