/** @import { SectionModel, Dimension, Linear } from './section-types.js' */
/** @import { FieldId } from '../domain/contracts.js' */
import { required } from '../domain/resolution/validation.js';
import { automatic, editableField } from '../domain/catalog.js';
import { measurementPlanes } from './measurements.js';
import { extendedRing } from '../domain/options.js';
import { mountProfile } from '../domain/resolution/mount-profile.js';

// Coordinates are [radius,Z] on a meridian, or [X,-Y] in plan. Nominal values such as
// across-flat diameters and wall allowances do not come from screen distances.
/** @param {SectionModel} model */
export function sectionDimensions(model) {
  const { parameters: p, dimensions: d, stats: s } = model;
  const planes = measurementPlanes(p);
  const { rear, front, first, last, face, stop, lens, inside } = planes;
  const cart = p.construction !== 'integral', plug = p.construction === 'retainer';
  const sleeve = p.mode === 'sleeve', end = stop?.z ?? front.z;
  const { cos, outerAt, innerAt } = mountProfile(p);
  const grid = d.gridStart ?? 0, tip = grid + p.height;
  const gridRadius = (d.gridDiameter ?? d.opticalFree) / (2 * cos);
  const outside = s.diameter / 2;
  /** @type {Dimension[]} */
  const items = [];
  /**
   * @param {string} id @param {FieldId | null} field @param {Dimension['axis']} axis
   * @param {number} from @param {number} to @param {number} at @param {string} [title] @param {number} [value]
   */
  function add(id, field, axis, from, to, at, title, value = Math.abs(to - from)) {
    items.push({ id, field, axis, from, to, at, title, value });
  }
  /** @param {'x'|'z'} axis @returns {Linear} */
  function linear(axis) {
    return (...args) => {
      const [id, from, to, at, , title, value] = args;
      const field = args.length === 4 ? args[0] : args[4];
      add(id, field, axis, from, to, at, title, value);
    };
  }
  const axial = linear('z'), radial = linear('x');
  /** @param {string} id @param {number} size @param {number} z
   * @param {FieldId} field @param {string} [title] */
  const diameter = (id, size, z, field, title) => radial(id, -size / 2, size / 2, z, field, title);
  axial('total', s.minZ, s.maxZ, outside, null, 'total');
  axial('height', grid, tip, 0);
  if (p.mountLength) axial('mountLength', rear.z, front.z, -outside);
  if (stop) {
    axial('engaged', rear.z, end, outside, 'stopPosition', 'engaged');
    axial('stopPosition', end, 0, -stop.diameter / 2);
    axial('stopThickness', end, end + p.stopThickness, stop.diameter / 2);
    if (p.stop === 'shoulder') diameter('stopOpening', p.stopOpening, end,
      editableField('stopOpening', p), automatic('stopOpening', p) ? 'stopBore' : undefined);
  }
  if (p.stop === 'flange' || (inside && plug)) radial('flangeWidth', outerAt(end), outerAt(end) + p.flangeWidth, end);

  diameter('diameter', first.diameter, first.z, 'diameter');
  if (p.shape === 'cone') diameter('diameterEnd', last.diameter, last.z, 'diameterEnd');
  if (stop) diameter('atStop', stop.diameter, stop.z, 'stopPosition', 'atStop');
  if (face) {
    diameter('visorRimOuter', required(face.outer), face.z, editableField('visorRimOuter', p),
      face.automatic ? 'face' : undefined);
    diameter('visorRimOpening', required(face.inner), face.z, 'visorRimOpening');
  }
  diameter('fit', d.fitEntrance, first.z, sleeve ? 'outerFit' : 'clearance', inside ? 'insertFit' : 'outerFit');
  if (p.shape === 'cone') diameter('fitEnd', d.fitEnd, last.z, 'diameterEnd', inside ? 'insertEnd' : 'outerEnd');
  if (p.mountLength) {
    const z = (rear.z + end) / 2;
    const r = inside ? outerAt(z) * cos : innerAt(z);
    radial('skirt', r, r + (inside ? -1 : 1) * p.skirt, z);
    const start = rear.z - (sleeve && p.sleeveLip ? p.lipThickness : 0);
    const mouth = sleeve ? required(d.sleeveInnerEntrance) / (2 * cos) : inside ? outerAt(rear.z) : innerAt(rear.z);
    axial('chamfer', start, start + p.chamfer, mouth,
      editableField('chamfer', p), automatic('chamfer', p) ? 'bevel' : undefined);
  }
  if (!sleeve) {
    const z = p.mountLength ? (rear.z + end) / 2 : tip / 2;
    const optic = p.mountLength ? (rear.diameter + (stop?.diameter ?? front.diameter)) / 4 : p.diameter / 2;
    radial('fitGap', optic, optic + (inside ? -1 : 1) * p.clearance / 2, z, 'clearance', 'fitGap');
  }
  if (lens.z !== null) {
    const gaps = required(d.lens);
    axial('lensRecess', lens.datum, lens.z, 0, 'lensRecess', undefined, required(p.lensRecess));
    axial('gridGap', lens.z, lens.z + gaps.gridGap, -gridRadius / 2, 'lensRecess', 'gridGap', gaps.gridGap);
    if (gaps.tipGap != null) axial('tipGap', lens.z, rear.z, outside, 'lensRecess', 'tipGap', gaps.tipGap);
  }
  const openingField = editableField('opticalDiameter', p);
  diameter('gridBore', d.gridDiameter ?? d.opticalFree, grid, openingField,
    openingField === 'openingMode' ? 'opening' : undefined);
  if (face && d.gridDiameter != null && d.opticalFree < d.gridDiameter) diameter('limited', d.opticalFree, face.z, 'visorRimOpening', 'limited');
  if (cart && d.shiftedOpticalFree != null && Number.isFinite(d.shiftedOpticalFree))
    diameter('shifted', d.shiftedOpticalFree, grid, 'cartridgeClearance', 'shifted');
  for (const key of /** @type {const} */ (['hexSize', 'wall'])) {
    const from = (key === 'wall' ? 1 : -1) * p.hexSize / 2;
    add(key, key, 'plan', from, from + p[key], 0);
  }
  if (!cart) {
    const r = outerAt(0) * cos;
    radial('rim', r - p.rim, r, grid);
    axial('frameDepth', tip, tip + p.frameDepth, gridRadius);
  } else {
    const z = required(d.ringStart), pocket = required(d.pocketDiameter) / 2;
    const cartRadius = required(d.cartridgeDiameter) / 2;
    diameter('cartDiameter', required(d.cartridgeDiameter), z, editableField('cartDiameter', p),
      automatic('cartDiameter', p) ? 'cart' : undefined);
    diameter('pocket', required(d.pocketDiameter), tip, 'cartridgeClearance', 'pocket');
    if (!inside || plug) {
      const bodyFlat = (outerAt(0) + (inside ? p.flangeWidth : 0)) * cos;
      radial('cartridgeBodyWall', bodyFlat - p.cartridgeBodyWall, bodyFlat, tip);
    }
    radial('play', cartRadius, pocket, grid + p.height / 2, 'cartridgeClearance', 'play');
    radial('cartridgeRim', gridRadius, gridRadius + required(d.frameActual), grid,
      editableField('cartridgeRim', p),
      extendedRing(p) && p.openingMode === 'auto' ? undefined : 'rim');
    axial('gridStandOff', z, grid, cartRadius);
    radial('cartridgeOverlap', cartRadius * cos - p.cartridgeOverlap, cartRadius * cos, plug ? z : tip);
    const play = p.cartridgeAxialPlay, lip = tip + (plug ? play : play / 2);
    // Radial bearing widths are lower bounds at maximum lateral play.
    // Use the effective outer edge, not the centred outline of the cartridge.
    const drift = pocket / cos - cartRadius * cos;
    for (const [key, plane] of /** @type {const} */ ([['frontBearing', lip], ['rearBearing', d.supportZ],
      ['seatBearing', z], ['tipBearing', lip]])) {
      if (d[key] == null) continue;
      const edge = key === 'rearBearing' ? cartRadius * cos : cartRadius * cos - drift;
      const start = key === 'tipBearing' ? edge - required(d.seatBearing) : edge - d[key];
      radial(key, start, start + d[key], required(plane), 'cartridgeOverlap', key, d[key]);
    }
    // Two-piece cartridges float between two equal gaps. Do not draw the full
    // requested travel at one end of the centred assembly.
    axial('cartridgeAxialPlay', tip, lip, cartRadius, 'cartridgeAxialPlay', plug ? undefined : 'halfPlay', plug ? play : play / 2);
    if (!plug) {
      axial('frameDepth', lip, lip + p.frameDepth, cartRadius);
      axial('travel', z - play / 2, z + play / 2, cartRadius, 'cartridgeAxialPlay', 'travel', play);
    } else {
      const bodyFront = required(d.bodyFront), plugDiameter = required(d.plugDiameter);
      axial('cartridgeSeat', required(d.supportZ), z, cartRadius);
      axial('retainerLength', lip, bodyFront, pocket);
      axial('retainerThickness', bodyFront, s.maxZ, pocket);
      axial('retainerChamfer', lip, lip + p.retainerChamfer, plugDiameter / (2 * cos));
      radial('plugFit', pocket, plugDiameter / 2, bodyFront, 'retainerInterference', 'plugFit');
    }
  }
  if (d.thread) {
    if (p.retention !== 'threaded') throw new Error('Unexpected thread');
    const { start, end: finish, full } = d.thread;
    const at = start + p.threadRunout;
    const radiusAt = /** @param {number} z */ z => inside ? outerAt(z) : innerAt(z) * cos;
    const radius = radiusAt(at);
    axial('threadSpan', at, at + full, radius, 'threadRunout', 'threadSpan');
    axial('threadRunout', start, at, radius);
    axial('threadRelief', finish, end, radius);
    // At +X the major flat is centred on kT, the minor one on (k+½)T.
    // Only dimension features present in the full-depth part of the cut.
    const pitch = p.threadPitch, half = p.threadFlat / 2;
    const crest = Math.ceil((at + half) / pitch) * pitch;
    if (crest + half <= at + full)
      axial('threadFlat', crest - half, crest + half, radiusAt(crest) + (inside ? p.threadDepth : 0));
    if (full >= pitch) {
      const a = crest + pitch <= at + full ? crest : at;
      axial('threadPitch', a, a + pitch, radiusAt(a));
    }
    const offset = inside ? 0 : pitch / 2;
    const z = Math.ceil((at - offset) / pitch) * pitch + offset;
    if (z <= at + full)
      radial('threadDepth', radiusAt(z), radiusAt(z) + (inside ? 1 : -1) * p.threadDepth, z);
  }
  if (p.mode === 'slotted') {
    const halfWidth = p.slotWidth / 2;
    const lips = required(model.components[0]?.slotCut).flat()
      .filter(([x, y]) => x > 0 && Math.abs(y - halfWidth) < 1e-5).map(([x]) => x);
    if (lips.length) add('slotWidth', 'slotWidth', 'slot', -halfWidth, halfWidth, (Math.min(...lips) + Math.max(...lips)) / 2);
    const band = rear.z + p.clampPosition;
    const availableFrom = rear.z + (automatic('clampPosition', p) ? p.chamfer : p.clampPosition);
    axial('bandSpace', availableFrom, rear.z + p.slotLength - halfWidth, outside, 'clampWidth', 'bandSpace');
    axial('clampWidth', band, band + p.clampWidth, outerAt(band));
    const middle = band + p.clampWidth / 2;
    radial('clampRecess', outerAt(middle) - p.clampRecess, outerAt(middle), middle);
    axial('clampPosition', rear.z, band, outside, editableField('clampPosition', p),
      automatic('clampPosition', p) ? 'band' : undefined);
    axial('slotLength', rear.z, rear.z + p.slotLength, -outside, editableField('slotLength', p),
      automatic('slotLength', p) ? 'slots' : undefined);
    axial('bridge', front.z - p.bridge, front.z, outside);
    axial('continuous', rear.z + p.slotLength, front.z, -outside, editableField('slotLength', p), 'continuous');
  }
  if (sleeve) {
    const endDiameter = required(d.sleeveInnerEnd);
    const radius = endDiameter / 2, z = -p.sleeveFrontGap;
    radial('sleeveThickness', radius, radius + p.sleeveThickness, z);
    radial('innerFit', radius - p.innerFit / 2, radius, z, 'innerFit', 'innerGap', p.innerFit / 2);
    radial('outerFit', radius + p.sleeveThickness, radius + p.sleeveThickness + p.outerFit / 2, z,
      'outerFit', 'outerGap', p.outerFit / 2);
    axial('sleeveFrontGap', z, 0, radius);
    if (p.sleeveLip) {
      const outer = required(d.sleeveOuterEntrance) / 2;
      axial('lipThickness', s.minZ, rear.z, outer);
      radial('lipWidth', outer / cos, outer / cos + p.lipWidth, rear.z);
    }
    if (d.ribs) {
      const x = required(d.ribs.centers[0]), center = rear.z + x;
      const startDiameter = required(d.sleeveInnerEntrance);
      const r = (startDiameter + (endDiameter - startDiameter) * x / (p.mountLength - p.sleeveFrontGap)) / 2;
      radial('ribHeight', r - p.ribHeight, r, center);
      radial('ribFit', r - p.innerFit / 2, r - p.ribHeight, center, 'ribHeight', 'ribFit', d.ribs.fit / 2);
      axial('ribWidth', center - p.ribWidth / 2, center + p.ribWidth / 2, r);
    }
  }
  for (const [i, groove] of (d.oRings?.grooves ?? []).entries()) {
    const field = i ? 'oRingSecondPosition' : 'oRingPosition';
    axial(field, groove.z - groove.x, groove.z, groove.meanDiameter / 2, field,
      p[field] == null ? i ? 'ring2' : 'ring1' : undefined);
    axial('groove' + i, groove.start, groove.end, groove.meanDiameter / 2, 'oRingSection', i ? 'groove2' : 'groove1');
    const edge = groove.edges.find(e => e.wall === groove.wall);
    const root = required(edge).root * cos;
    radial('grooveWall' + i, root, root + (inside ? -1 : 1) * groove.wall,
      edge === groove.edges[0] ? groove.start : groove.end, 'oRingSection', i ? 'wall2' : 'wall1');
  }
  return { planes, items };
}
