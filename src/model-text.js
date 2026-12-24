import { createTranslator, formatNumber } from './i18n.js';
import { extendedRing } from './designs.js';
import { ringIDLimit } from './o-ring.js';
import { ribFitText } from './field-text.js';
import { seatDiameter } from './mount-checks.js';
import { componentIds } from './matrix.js';

export function constructionLabel(p, translate) {
  const count = componentIds(p).length;
  return translate(count === 1 ? 'option.onePart' : 'option.manyParts',
    { count, name: translate('option.construction.' + p.construction) });
}

export function formatRingID(groove, language) {
  const max = groove.seat ?? groove.diameter;
  return formatNumber(groove.id === max ? ringIDLimit(max) : groove.id, 6, language);
}

/** Localize presentation metadata; all geometry buffers and parameters are shared. */
export function localizeModel(model, language) {
  const t = createTranslator(language);
  const ringTest = model.parameters.construction === 'integral' && !model.parameters.mountLength && !model.dimensions.oRings;
  const coupon = ringTest ? { key: 'coupon.ring', params: { length: model.coupons[0].bounds.max[2] - model.coupons[0].bounds.min[2] } } : model.couponDescription;
  return {
    ...model,
    components: model.components.map(piece => ({ ...piece, label: t(piece.labelKey) })),
    coupons: model.coupons.map(piece => ({ ...piece, label: t(piece.labelKey) })),
    dimensions: { ...model.dimensions, mode: t(model.dimensions.mode) },
    notes: model.notes.filter(note => model.parameters.schemaVersion < 4 || note.key !== 'note.mark').map(note => t(note.key, note.params)),
    couponDescription: t(coupon.key, coupon.params),
  };
}
export function partsList(model, t) {
  const hardware = [];
  if (model.parameters.mode === 'slotted') hardware.push(t('summary.clampItem'));
  const count = model.dimensions.oRings?.grooves.length ?? 0;
  if (count) hardware.push(t('summary.ringItem', { count }));
  const total = model.components.length + count + Number(model.parameters.mode === 'slotted');
  const lines = [t('summary.printed', { count: model.components.length,
    parts: model.components.map(piece => t(piece.labelKey)).join(' + ') })];
  if (hardware.length) lines.push(t('summary.hardware', { parts: hardware.join(' + '), total }));
  return lines;
}
export function summaryLines(model, language) {
  const t = createTranslator(language), fmt = (n, digits = 2) => formatNumber(n, digits, language);
  const { stats: s, dimensions: d, parameters: p } = model;
  const inside = p.mode === 'insert' && p.construction !== 'integral';
  const recessed = inside && p.construction === 'visor';
  const fitKind = t(p.mode === 'insert' ? 'summary.insertFit' : p.mode === 'sleeve' ? 'summary.sleeveFit' : 'summary.outerFit');
  const header = p.schemaVersion === 5 ? [
    [t('option.position.' + p.position), t('option.shape.' + p.shape),
      t(p.construction === 'integral' ? 'summary.integral' : p.construction === 'visor' ? 'summary.visor' : 'summary.cartWithPlug')].join(' · '),
    [t('option.retention.' + p.retention), p.stop !== 'none' && t('option.stop.' + p.stop)].filter(Boolean).join(' · '),
  ] : [p.schemaVersion === 4 ? t('design.' + p.design) : d.mode];
  const lines = [...header,
    ...(d.thread ? threadSummary(model, language) : [p.shape === 'cone' ? t('summary.fit', { kind: fitKind, entrance: fmt(d.fitEntrance), end: fmt(d.fitEnd) }) : t('summary.fitCylinder', { kind: fitKind, value: fmt(d.fitEntrance) })]),
    t(recessed ? 'summary.recessLength' : 'summary.length', { mount: fmt(s.mountLength), height: fmt(s.height), total: fmt(s.totalLength) }),
    ...(p.mountLength && p.mode !== 'insert' ? [t('summary.skirt', { entrance: fmt(d.skirtOuterEntrance), end: fmt(d.skirtOuterEnd) })] : []),
    extendedRing(p)
      ? t(p.construction === 'visor' ? 'summary.ringOptics' : 'summary.plugOptics', {
        grid: fmt(d.gridDiameter), optic: p.construction === 'visor' ? fmt(p.visorRimOpening) : '', opening: fmt(d.opticalFree), closed: s.closedResiduals,
      })
      : t('summary.optical', { opening: fmt(d.opticalFree), closed: s.closedResiduals }),
    ...partsList(model, t)];
  const detached = p.construction !== 'integral';
  lines.push(t(inside ? (recessed ? 'summary.originRecess' : 'summary.originInsertPlug')
    : !detached ? 'summary.originGrid' : p.schemaVersion < 4 || p.calculation === 'legacy' ? 'summary.originLegacy' : p.construction === 'visor' ? 'summary.originCaptured' : 'summary.originPlug', { start: fmt(d.gridStart || 0), support: fmt(d.supportZ || 0) }));
  if (p.shape === 'cone') lines.push(t('summary.taper', { angle: fmt(d.taperDegrees) }));
  if (p.stop !== 'none') lines.push(t('summary.stop', { position: fmt(p.stopPosition), thickness: fmt(p.stopThickness), length: fmt(p.mountLength - p.stopPosition) }));
  if (p.stop !== 'none' && p.shape === 'cone') {
    lines.push(t('summary.coneStopDiameter', { diameter: fmt(seatDiameter(p)) }));
  }
  if (p.mode === 'slotted') lines.push(t('summary.slots', { count: p.slotCount, width: fmt(p.slotWidth),
    length: fmt(p.slotLength), band: fmt(p.mountLength - p.slotLength), start: fmt(p.clampPosition),
    clamp: fmt(p.clampWidth), depth: fmt(p.clampRecess) }));
  if (p.mode === 'sleeve') lines.push(detached
    ? t(p.shape === 'cone' ? 'summary.sleeveCartCone' : 'summary.sleeveCart', { gap: fmt(p.sleeveFrontGap), inner: fmt(d.sleeveInnerEntrance),
      outer: fmt(d.sleeveOuterEntrance), innerEnd: fmt(d.sleeveInnerEnd), outerEnd: fmt(d.sleeveOuterEnd), play: fmt(d.sleevePlay, 4) })
    : t('summary.sleeve', { gap: fmt(p.sleeveFrontGap), innerEntrance: fmt(d.sleeveInnerEntrance), innerEnd: fmt(d.sleeveInnerEnd), outerEntrance: fmt(d.sleeveOuterEntrance), outerEnd: fmt(d.sleeveOuterEnd) }));
  if (p.lensKnown) lines.push(t(p.schemaVersion >= 4 ? (p.lensRecess < 0 ? 'summary.lensSigned' : p.construction === 'retainer' ? 'summary.lensSeatReference' : detached || p.stop !== 'none' ? 'summary.lensReference' : 'summary.lensNominal') : 'summary.lens', { distance: fmt(p.schemaVersion >= 4 ? p.lensRecess : p.lensDistance) }));
  if (d.lens?.tipGap != null) lines.push(t(d.lens.tipGap < 0 ? 'summary.tipPast' : 'summary.tipGap',
    { gap: fmt(Math.abs(d.lens.tipGap), 5) }));
  if (d.lens && !detached && p.stop !== 'none') lines.push(t('summary.gridGap', { gap: fmt(d.lens.gridGap, 5) }));
  if (p.construction !== 'integral') {
    if (p.schemaVersion < 4) lines.push(constructionLabel(p, t));
    if (p.construction === 'visor') lines.push(t(d.thread && !inside ? 'summary.threadFace' : recessed ? 'summary.recessReference'
      : p.frontFace === 'flush' ? (p.shape === 'cone' ? 'summary.visorReferenceCone' : 'summary.visorReferenceFlush') : 'summary.visorReference',
      { outer: fmt(p.visorRimOuter), inner: fmt(p.visorRimOpening) }));
    lines.push(t('summary.cartridge', { diameter: fmt(d.cartridgeDiameter), pocket: fmt(d.pocketDiameter), clearance: fmt(p.cartridgeClearance), axial: fmt(p.cartridgeAxialPlay) }));
    lines.push(t(p.construction === 'visor' ? 'summary.cartridgeSupport' : 'summary.plugSupport', { z: fmt(d.supportZ), opening: fmt(d.shiftedOpticalFree) }));
    if (d.lens) lines.push(t('summary.lensGap', { gap: fmt(d.lens.gridGap, 5) }));
    if (extendedRing(p)) lines.push(t('summary.extendedRing', { frame: fmt(d.frameActual, 3), offset: fmt(p.gridStandOff, 6),
      height: fmt(p.height + p.gridStandOff), pocket: fmt(p.height + p.gridStandOff + p.cartridgeAxialPlay) }));
    else if (p.schemaVersion >= 4) lines.push(t('summary.resolvedFrame', { frame: fmt(d.frameActual), start: fmt(d.gridStart), offset: fmt(p.gridStandOff, 6) }));
    if (d.tipBearing !== undefined) lines.push(t('summary.plugBearings', {
      seat: fmt(d.seatBearing, 3), tip: fmt(d.tipBearing, 3), required: fmt(p.cartridgeOverlap, 6),
    }));
    if (d.flushContact) lines.push(t('note.flushGrid'));
    if (p.construction === 'retainer') lines.push(t('summary.retainer', { diameter: fmt(d.plugDiameter), interference: fmt(p.retainerInterference), length: fmt(p.retainerLength), thickness: fmt(p.retainerThickness) }));
  }
  if (d.oRings) lines.push(...ringSummary(model, language));
  if (d.ribs) lines.push(...ribSummary(model, language));
  if (p.schemaVersion < 4) lines.push(t('summary.mark', { height: fmt(p.markHeight, 3), depth: fmt(p.markDepth, 3) }));
  else lines.push(t('summary.resolvedChamfer', { value: fmt(p.chamfer) }));
  return lines;
}
function threadSummary(model, language) {
  const { dimensions: { thread: r }, parameters: p } = model;
  if (!r) return [];
  const t = createTranslator(language), cone = p.shape === 'cone';
  const dim = (first, last) => (cone ? [first, last] : [first]).map(n => formatNumber(n, 5, language)).join(' / ');
  return [
    t('summary.threadDiameters', { type: t(r.male ? 'thread.male' : 'thread.female'), planes: cone ? 'A1 / A2' : 'A',
      minor: dim(r.minorA, r.minorB), major: dim(r.majorA, r.majorB) }),
    t('summary.threadProfile', { pitch: p.threadPitch, starts: p.threadStarts, lead: r.lead,
      hand: t(p.threadHand === 'right' ? 'option.threadRight' : 'option.threadLeft'),
      angle: p.threadAngle, depth: p.threadDepth, high: p.threadFlat, low: formatNumber(r.lowFlat, 4, language), gap: p.clearance }),
    t('summary.threadLength', { start: r.start, end: r.end, length: r.length, full: r.full, turns: formatNumber(r.turns, 3, language) }),
    ...(r.turns < 1 ? [t('note.threadShort')] : []),
    ...(p.clearance === 0 ? [t('note.threadZero')] : []),
    ...(r.crestOverlap <= 0 ? [t('note.threadFacets')] : []),
  ];
}
function ribSummary(model, language) {
  const { dimensions: { ribs }, parameters: p } = model;
  if (!ribs) return [];
  const t = createTranslator(language);
  return [t('summary.ribs', { count: p.ribCount, height: p.ribHeight, width: p.ribWidth,
    first: ribs.centers[0], gap: ribs.gap, minimum: ribs.minimum }), ribFitText(ribs.fit, t)];
}
function ringSummary(model, language) {
  const r = model.dimensions.oRings, t = createTranslator(language);
  if (!r) return [];
  const mm = n => formatNumber(n, 3, language);
  const band = model.parameters.mode === 'slotted' ? [
    t('summary.slotRingBand', { start: mm(r.lower), end: mm(r.span), length: mm(r.span - r.lower),
      distance: mm(r.lands[0]), minimum: mm(Math.min(...r.lands)) }),
  ] : [];
  if (r.external) {
    return [
      t('summary.insertRings', { section: mm(model.parameters.oRingSection), squeeze: mm(model.parameters.oRingSqueeze) }),
      ...r.grooves.map((g, i) => t('summary.insertGroove', { number: i + 1, position: mm(g.x), diameter: mm(g.diameter),
        id: formatRingID(g, language), stretch: mm(g.stretch), seat: mm(g.seat), depth: mm(g.depth), width: mm(g.width), wall: mm(g.wall) })),
    ];
  }
  if (model.parameters.shape === 'cone') {
    return [
      ...band,
      t('summary.coneRings', { section: mm(model.parameters.oRingSection), squeeze: model.parameters.oRingSqueeze, depth: mm(r.depth) }),
      ...r.grooves.map((g, i) => t('summary.coneGroove', { number: i + 1, position: mm(g.x), diameter: mm(g.diameter),
        id: formatRingID(g, language), width: mm(g.width), wall: mm(g.wall) })),
    ];
  }
  const [first] = r.grooves;
  return [
    ...band,
    t('summary.oRings', { count: r.count, id: formatRingID(first, language), section: mm(model.parameters.oRingSection),
      squeeze: model.parameters.oRingSqueeze, positions: r.grooves.map(g => mm(g.x)).join(' / ') }),
    t('summary.groove', { depth: mm(r.depth), width: mm(first.width), wall: mm(r.wall) }),
  ];
}
export function packageNotes(model, kind, language) {
  const t = createTranslator(language), localized = localizeModel(model, language);
  const description = kind === 'probeta' ? localized.couponDescription : t('export.assembly');
  return [`Killflash · ALPHA WOLVES TACTICAL · JSON v${model.parameters.schemaVersion} · ${t(`export.${kind}`)}`, t('export.units'),
    description, ...partsList(kind === 'probeta' ? { ...model, components: model.coupons } : model, t), ...threadSummary(model, language), ...ringSummary(model, language), ...ribSummary(model, language), ...localized.notes, t('export.references'), ''].join('\n');
}
