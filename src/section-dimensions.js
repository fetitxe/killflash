import { measurementPlanes } from './measurement-guide.js';
import { extendedRing } from './designs.js';
import { mountProfile } from './mount-profile.js';

// Coordinates are [radius,Z] on a meridian, or [X,-Y] in plan. Nominal values such as
// across-flat diameters and wall allowances do not come from screen distances.
export function sectionDimensions(model) {
  const { parameters: p, dimensions: d, stats: s } = model;
  const planes = measurementPlanes(p);
  const { rear, front, face, stop, lens, inside } = planes;
  const cart = p.construction !== 'integral', plug = p.construction === 'retainer';
  const sleeve = p.mode === 'sleeve', end = stop?.z ?? front.z;
  const { cos, outerAt, innerAt } = mountProfile(p);
  const grid = d.gridStart ?? 0, tip = grid + p.height;
  const gridRadius = (d.gridDiameter ?? d.opticalFree) / (2 * cos);
  const cartRadius = d.cartridgeDiameter / 2;
  const outside = s.diameter / 2;
  const items = [];
  function add(id, field, axis, from, to, at, title, value = Math.abs(to - from)) {
    items.push({ id, field, axis, from, to, at, title, value });
  }
  const axial = (key, a, b, x, field = key, title, value) => add(key, field, 'z', a, b, x, title, value);
  const radial = (key, a, b, z, field = key, title, value) => add(key, field, 'x', a, b, z, title, value);
  const diameter = (key, size, z, field, title) => radial(key, -size / 2, size / 2, z, field, title);
  axial('total', s.minZ, s.maxZ, outside, null, 'total');
  axial('height', grid, tip, 0);
  if (p.mountLength) axial('mountLength', rear.z, front.z, -outside);
  if (stop) {
    axial('engaged', rear.z, end, outside, 'stopPosition', 'engaged');
    axial('stopPosition', end, 0, -stop.diameter / 2);
    axial('stopThickness', end, end + p.stopThickness, stop.diameter / 2);
    if (p.stop === 'shoulder') diameter('stopOpening', p.stopOpening, end,
      p.shoulderSizing === 'auto' ? 'shoulderSizing' : 'stopOpening', p.shoulderSizing === 'auto' ? 'stopBore' : undefined);
  }
  if (p.stop === 'flange' || (inside && plug)) radial('flangeWidth', outerAt(end), outerAt(end) + p.flangeWidth, end);

  const first = inside ? front : rear, last = inside ? rear : front;
  diameter('diameter', first.diameter, first.z);
  if (p.shape === 'cone') diameter('diameterEnd', last.diameter, last.z);
  if (stop) diameter('atStop', stop.diameter, stop.z, 'stopPosition', 'atStop');
  if (face) {
    diameter('visorRimOuter', face.outer, face.z, face.automatic ? 'frontFace' : 'visorRimOuter',
      face.automatic ? 'face' : undefined);
    diameter('visorRimOpening', face.inner, face.z);
  }
  diameter('fit', d.fitEntrance, first.z, sleeve ? 'outerFit' : 'clearance', inside ? 'insertFit' : 'outerFit');
  if (p.shape === 'cone') diameter('fitEnd', d.fitEnd, last.z, 'diameterEnd', inside ? 'insertEnd' : 'outerEnd');
  if (p.mountLength) {
    const z = (rear.z + end) / 2;
    const r = inside ? outerAt(z) * cos : innerAt(z);
    radial('skirt', r, r + (inside ? -1 : 1) * p.skirt, z);
    const start = rear.z - (sleeve && p.sleeveLip ? p.lipThickness : 0);
    const mouth = sleeve ? d.sleeveInnerEntrance / (2 * cos) : inside ? outerAt(rear.z) : innerAt(rear.z);
    axial('chamfer', start, start + p.chamfer, mouth,
      p.chamferMode === 'auto' ? 'chamferMode' : 'chamfer', p.chamferMode === 'auto' ? 'bevel' : undefined);
  }
  if (!sleeve) {
    const z = p.mountLength ? (rear.z + end) / 2 : tip / 2;
    const optic = p.mountLength ? (rear.diameter + (stop?.diameter ?? front.diameter)) / 4 : p.diameter / 2;
    radial('fitGap', optic, optic + (inside ? -1 : 1) * p.clearance / 2, z, 'clearance', 'fitGap');
  }
  if (lens.z !== null) {
    axial('lensRecess', lens.datum, lens.z, 0, 'lensRecess', undefined, p.lensRecess);
    axial('gridGap', lens.z, lens.z + d.lens.gridGap, -gridRadius / 2, 'lensRecess', 'gridGap', d.lens.gridGap);
    if (d.lens.tipGap != null) axial('tipGap', lens.z, rear.z, outside, 'lensRecess', 'tipGap', d.lens.tipGap);
  }
  const openingField = p.openingMode === 'custom' ? 'opticalDiameter' : 'openingMode';
  diameter('gridBore', d.gridDiameter ?? d.opticalFree, grid, openingField,
    openingField === 'openingMode' ? 'opening' : undefined);
  if (face && d.opticalFree < d.gridDiameter) diameter('limited', d.opticalFree, face.z, 'visorRimOpening', 'limited');
  if (cart && Number.isFinite(d.shiftedOpticalFree))
    diameter('shifted', d.shiftedOpticalFree, grid, 'cartridgeClearance', 'shifted');
  for (const key of ['hexSize', 'wall']) {
    const from = (key === 'wall' ? 1 : -1) * p.hexSize / 2;
    add(key, key, 'plan', from, from + p[key], 0);
  }
  if (!cart) {
    const r = outerAt(0) * cos;
    radial('rim', r - p.rim, r, grid);
    axial('frameDepth', tip, tip + p.frameDepth, gridRadius);
  } else {
    const z = d.ringStart, pocket = d.pocketDiameter / 2;
    diameter('cartDiameter', d.cartridgeDiameter, z, p.cartSizing === 'fixed' ? 'cartDiameter' : 'cartSizing',
      p.cartSizing === 'fixed' ? undefined : 'cart');
    diameter('pocket', d.pocketDiameter, tip, 'cartridgeClearance', 'pocket');
    if (!inside || plug) {
      const bodyFlat = (outerAt(0) + (inside ? p.flangeWidth : 0)) * cos;
      radial('cartridgeBodyWall', bodyFlat - p.cartridgeBodyWall, bodyFlat, tip);
    }
    radial('play', cartRadius, pocket, grid + p.height / 2, 'cartridgeClearance', 'play');
    radial('cartridgeRim', gridRadius, gridRadius + d.frameActual, grid,
      extendedRing(p) && p.openingMode === 'custom' ? 'opticalDiameter' : 'cartridgeRim',
      extendedRing(p) && p.openingMode === 'auto' ? undefined : 'rim');
    axial('gridStandOff', z, grid, cartRadius);
    radial('cartridgeOverlap', cartRadius * cos - p.cartridgeOverlap, cartRadius * cos, plug ? z : tip);
    const play = p.cartridgeAxialPlay, lip = tip + (plug ? play : play / 2);
    // Radial bearing widths are lower bounds at maximum lateral play.
    // Use the effective outer edge, not the centred outline of the cartridge.
    const drift = pocket / cos - cartRadius * cos;
    for (const [key, plane] of [['frontBearing', lip], ['rearBearing', d.supportZ],
      ['seatBearing', z], ['tipBearing', lip]]) {
      if (d[key] == null) continue;
      const edge = key === 'rearBearing' ? cartRadius * cos : cartRadius * cos - drift;
      const start = key === 'tipBearing' ? edge - d.seatBearing : edge - d[key];
      radial(key, start, start + d[key], plane, 'cartridgeOverlap', key, d[key]);
    }
    // Two-piece cartridges float between two equal gaps. Do not draw the full
    // requested travel at one end of the centred assembly.
    axial('cartridgeAxialPlay', tip, lip, cartRadius, 'cartridgeAxialPlay', plug ? undefined : 'halfPlay', plug ? play : play / 2);
    if (!plug) {
      axial('frameDepth', lip, lip + p.frameDepth, cartRadius);
      axial('travel', z - play / 2, z + play / 2, cartRadius, 'cartridgeAxialPlay', 'travel', play);
    } else {
      axial('cartridgeSeat', d.supportZ, z, cartRadius);
      axial('retainerLength', lip, d.bodyFront, pocket);
      axial('retainerThickness', d.bodyFront, s.maxZ, pocket);
      axial('retainerChamfer', lip, lip + p.retainerChamfer, d.plugDiameter / (2 * cos));
      radial('plugFit', pocket, d.plugDiameter / 2, d.bodyFront, 'retainerInterference', 'plugFit');
    }
  }
  if (d.thread) {
    const { start, end: finish, full } = d.thread;
    const at = start + p.threadRunout;
    const radiusAt = z => inside ? outerAt(z) : innerAt(z) * cos;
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
    const lips = model.components[0].slotCut.flat()
      .filter(([x, y]) => x > 0 && Math.abs(y - halfWidth) < 1e-5).map(([x]) => x);
    if (lips.length) add('slotWidth', 'slotWidth', 'slot', -halfWidth, halfWidth, (Math.min(...lips) + Math.max(...lips)) / 2);
    const band = rear.z + p.clampPosition;
    const availableFrom = rear.z + (p.clampSizing === 'auto' ? p.chamfer : p.clampPosition);
    axial('bandSpace', availableFrom, rear.z + p.slotLength - halfWidth, outside, 'clampWidth', 'bandSpace');
    axial('clampWidth', band, band + p.clampWidth, outerAt(band));
    const middle = band + p.clampWidth / 2;
    radial('clampRecess', outerAt(middle) - p.clampRecess, outerAt(middle), middle);
    axial('clampPosition', rear.z, band, outside, p.clampSizing === 'auto' ? 'clampSizing' : 'clampPosition',
      p.clampSizing === 'auto' ? 'band' : undefined);
    axial('slotLength', rear.z, rear.z + p.slotLength, -outside, p.slotSizing === 'auto' ? 'bridge' : 'slotLength',
      p.slotSizing === 'auto' ? 'slots' : undefined);
    axial('bridge', front.z - p.bridge, front.z, outside);
    axial('continuous', rear.z + p.slotLength, front.z, -outside, p.slotSizing === 'auto' ? 'bridge' : 'slotLength', 'continuous');
  }
  if (sleeve) {
    const radius = d.sleeveInnerEnd / 2, z = -p.sleeveFrontGap;
    radial('sleeveThickness', radius, radius + p.sleeveThickness, z);
    radial('innerFit', radius - p.innerFit / 2, radius, z, 'innerFit', 'innerGap', p.innerFit / 2);
    radial('outerFit', radius + p.sleeveThickness, radius + p.sleeveThickness + p.outerFit / 2, z,
      'outerFit', 'outerGap', p.outerFit / 2);
    axial('sleeveFrontGap', z, 0, radius);
    if (p.sleeveLip) {
      axial('lipThickness', s.minZ, rear.z, d.sleeveOuterEntrance / 2);
      radial('lipWidth', d.sleeveOuterEntrance / (2 * cos), d.sleeveOuterEntrance / (2 * cos) + p.lipWidth, rear.z);
    }
    if (d.ribs) {
      const x = d.ribs.centers[0], center = rear.z + x;
      const r = (d.sleeveInnerEntrance + (d.sleeveInnerEnd - d.sleeveInnerEntrance) * x / (p.mountLength - p.sleeveFrontGap)) / 2;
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
    const root = edge.root * cos;
    radial('grooveWall' + i, root, root + (inside ? -1 : 1) * groove.wall,
      edge === groove.edges[0] ? groove.start : groove.end, 'oRingSection', i ? 'wall2' : 'wall1');
  }
  return { planes, items };
}
