/** @import { Work, Checks } from './types.js' */
import { quiet } from './limits.js';
import { ParameterError } from './validation.js';

// A2 is at the tip of an insert or the front of an exterior mount.
/** @param {Work} p */
export const opticEnd = p => p.shape === 'cone' ? p.diameterEnd : p.diameter;

// Resolve the functional surface before sizing either a grid or a cartridge.
// Both solvers use the same end diameters, polygon convention and Z direction.
/** @param {Work} p @param {number} femaleDepth @param {Checks} [ctx] */
export function mountProfile(p, femaleDepth = 0, ctx = quiet) {
  const { outside, guide, dimensions } = ctx;
  const isInsert = p.mode === 'insert', flexible = p.mode === 'sleeve';
  let sleeveInnerEntrance, sleeveInnerEnd, sleeveOuterEntrance, sleeveOuterEnd;
  const end = opticEnd(p);
  let fitEntrance = isInsert ? p.diameter - p.clearance : p.diameter + p.clearance;
  let fitEnd = isInsert ? end - p.clearance : end + p.clearance;
  if (isInsert) guide('clearance', p.clearance, '<', Math.min(p.diameter, end));
  if (flexible) {
    dimensions(p, 'sleeveThickness');
    dimensions(p, 'innerFit outerFit', 'signed');
    dimensions(p, 'sleeveFrontGap', 'nonnegative');
    guide('mountLength', p.mountLength, '>', p.sleeveFrontGap);
    guide('sleeveFrontGap', p.sleeveFrontGap, '<', p.mountLength - p.chamfer + (p.sleeveLip ? p.lipThickness : 0));
    guide('sleeveThickness', p.sleeveThickness, '>', -p.outerFit / 2);
    if (outside('sleeveFrontGap', p.sleeveFrontGap, '<', p.mountLength)) throw new ParameterError('error.sleeveLength', ['sleeveFrontGap', 'mountLength']);
    const sleeveLength = p.mountLength - p.sleeveFrontGap + (p.sleeveLip ? p.lipThickness : 0);
    guide('sleeveThickness', p.sleeveThickness, '>', p.chamfer);
    if (outside('chamfer', p.chamfer, '<', Math.min(p.sleeveThickness, sleeveLength))) throw new ParameterError('error.sleeveChamfer', ['chamfer', 'sleeveThickness', 'sleeveFrontGap', 'mountLength']);
    if (!p.interference && (outside('innerFit', p.innerFit, '≥', 0) || outside('outerFit', p.outerFit, '≥', 0))) throw new ParameterError('error.interferenceRequired', ['interference', 'innerFit', 'outerFit']);
    sleeveInnerEntrance = p.diameter + p.innerFit; sleeveInnerEnd = end + p.innerFit;
    sleeveOuterEntrance = sleeveInnerEntrance + 2 * p.sleeveThickness;
    sleeveOuterEnd = sleeveInnerEnd + 2 * p.sleeveThickness;
    fitEntrance = sleeveOuterEntrance + p.outerFit; fitEnd = sleeveOuterEnd + p.outerFit;
    if (outside('innerFit', p.innerFit, '>', -Math.min(p.diameter, end), Math.min(sleeveInnerEntrance, sleeveInnerEnd) <= 0) ||
        outside('outerFit', p.outerFit, '>', -Math.min(sleeveOuterEntrance, sleeveOuterEnd), Math.min(fitEntrance, fitEnd) <= 0))
      throw new ParameterError('error.fitDiameter', ['innerFit', 'outerFit', 'diameter', 'diameterEnd']);
    if (outside('outerFit', p.outerFit, '>', -2 * p.sleeveThickness)) throw new ParameterError('error.sleeveWall', ['outerFit', 'sleeveThickness']);
    if (p.sleeveLip) {
      dimensions(p, 'lipWidth lipThickness');
      if (outside('lipWidth', p.lipWidth, '>', p.outerFit / (2 * Math.cos(Math.PI / p.segments)) + p.chamfer)) throw new ParameterError('error.lipReach', ['lipWidth', 'outerFit', 'chamfer']);
    }
  }
  // New exterior bores are specified across flats; insert OD remains at vertices,
  // preserving v1 exactly. See architecture for polygon tolerances.
  const cos = Math.cos(Math.PI / p.segments);
  const fitAt = /** @param {number} z */ z => {
    const u = p.mountLength ? Math.max(0, Math.min(1, (z + p.mountLength) / p.mountLength)) : 1;
    return isInsert ? fitEnd + (fitEntrance - fitEnd) * u : fitEntrance + (fitEnd - fitEntrance) * u;
  };
  const rootAt = /** @param {number} z */ z => isInsert ? fitAt(z) / 2 * cos - p.skirt : fitAt(z) / (2 * cos);
  const outerAt = /** @param {number} z */ z => isInsert ? fitAt(z) / 2 : (rootAt(z) + p.skirt) / cos;
  // Size the clear aperture and loading path at the female crests. The
  // outside wall is dimensioned from the deeper root, never from a crest.
  const innerAt = femaleDepth ? /** @param {number} z */ z => rootAt(z) - femaleDepth / cos : rootAt;
  return { cos, fitEntrance, fitEnd, fitAt, innerAt, outerAt,
    sleeveInnerEntrance, sleeveInnerEnd, sleeveOuterEntrance, sleeveOuterEnd };
}

/** @param {Work} p */
export function entryChamfer(p) {
  if (!p.mountLength && p.mode === 'insert') return 0;
  if (p.chamferMode !== 'auto') return p.chamfer;
  const limits = [0.4, p.skirt - 0.25, p.mountLength / 4];
  if (p.mode === 'sleeve') limits.push(p.sleeveThickness - 0.25, (p.mountLength - p.sleeveFrontGap) / 4);
  return Math.max(0, Math.min(...limits));
}
