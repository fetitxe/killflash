/** @import { Work } from '../domain/resolution/types.js' */
/** @import { Field } from '../domain/catalog-types.js' */
/** @typedef {(key: string, values?: Record<string, unknown>) => string} Translate */
import { VALUES, onRim, needsRingStop, ringStopError, threaded, extendedRing, crestFit, withRibs } from '../domain/options.js';
import { fieldUnit, measurementSymbols, automatic, guideFields, detailFields, fieldFor } from '../domain/catalog.js';
import { faceLimit, lensDatum, seatDiameter } from '../domain/resolution/mount-checks.js';
import { threadSection } from '../domain/resolution/thread.js';
import { opticEnd } from '../domain/resolution/mount-profile.js';

/** @param {number | null} n @returns {n is number} */
const positive = n => n !== null && Number.isFinite(n) && n > 0;

// The optic is drawn before applying clearance. In the longitudinal view,
// positive Z points down, as in the actual section, even for an insert.
/** @param {Work} p */
export function measurementPlanes(p) {
  const inside = p.mode === 'insert', cone = p.shape === 'cone', stopped = p.stop !== 'none';
  const face = p.construction === 'visor', recessed = face && inside;
  const length = p.mountLength, offset = stopped ? p.stopPosition : 0;
  const base = lensDatum(p);
  const frontZ = p.construction === 'integral' || recessed ? 0 : base;
  const rearZ = frontZ - length;
  const first = { key: 'diameter', diameter: p.diameter, z: inside ? frontZ : rearZ };
  const last = { key: cone ? 'diameterEnd' : 'diameter', diameter: opticEnd(p), z: inside ? rearZ : frontZ };
  const limit = faceLimit(p);
  const flush = automatic('visorRimOuter', p);
  const outer = flush ? limit : p.visorRimOuter;
  const valid = positive(first.diameter) && positive(last.diameter) && Number.isFinite(frontZ) &&
    Number.isFinite(rearZ) && (positive(length) || onRim(p)) &&
    (!stopped || (positive(offset) && offset < length));
  return {
    inside, valid, first, last, rear: inside ? last : first, front: inside ? first : last,
    stop: stopped && valid ? { z: frontZ - offset, diameter: seatDiameter(p), span: length - offset } : null,
    face: face ? { z: base, limit, outer, inner: p.visorRimOpening, automatic: flush,
      valid: positive(limit) && positive(outer) && outer <= limit && positive(p.visorRimOpening) && p.visorRimOpening < outer } : null,
    lens: { datum: base, z: p.lensRecess != null && Number.isFinite(p.lensRecess) ? base - p.lensRecess : null },
  };
}

/** @param {Field} field @param {Work} p @param {Translate} t */
export function fieldPresentation(field, p, t) {
  const integral = p.construction === 'integral';
  const insert = p.mode === 'insert';
  const recessed = insert && p.construction === 'visor';
  let labelKey = field.label, hintKey = field.hint;
  switch (field.key) {
    case 'innerFit':
      if (withRibs(p)) hintKey = 'hint.baseFit';
      break;
    case 'oRingCount':
      if (insert) labelKey = 'field.insertRingCount';
      if (needsRingStop(p)) hintKey = ringStopError(p);
      else if (p.mode === 'slotted') hintKey = 'hint.slottedRings';
      else if (insert) hintKey = p.mountLength ? 'hint.insertRings' : 'hint.rimRings';
      else if (integral) hintKey = 'hint.integratedRings';
      break;
    case 'oRingID':
      if (p.shape === 'cone') {
        hintKey = 'hint.coneRingID';
        if (p.oRingCount === 'two') labelKey = 'field.oRingFirstID';
      }
      if (insert) hintKey = 'hint.insertRingID';
      break;
    case 'oRingSecondID':
      if (insert) hintKey = 'hint.insertRingID';
      break;
    case 'oRingSqueeze':
      if (insert) hintKey = 'hint.insertSqueeze';
      if (p.mode === 'slotted') hintKey = 'hint.slottedSqueeze';
      break;
    case 'oRingPosition':
      if (insert) hintKey = p.mountLength ? 'hint.insertPosition' : 'hint.rimPosition';
      if (p.stop === 'shoulder') hintKey = 'hint.ringPositionShoulder';
      if (p.mode === 'slotted') hintKey = 'hint.slottedRingPosition';
      break;
    case 'oRingSecondPosition':
      if (insert) hintKey = 'hint.insertSecondPosition';
      if (p.stop === 'shoulder') hintKey = 'hint.secondPositionShoulder';
      if (p.mode === 'slotted') hintKey = 'hint.slottedSecondPosition';
      break;
    case 'bridge':
      if (p.slotSizing === 'auto') {
        labelKey = 'field.autoBridge';
        hintKey = 'hint.autoBridge';
      }
      break;
    case 'diameter':
      labelKey = p.shape === 'cone' ? (p.mode === 'insert' ? 'controls.diameterInsertEntrance' : 'controls.diameterOuterEntrance') : p.mode === 'insert' ? 'controls.diameterInsert' : 'controls.diameterOuter';
      hintKey = p.shape === 'cone' ? (p.mode === 'insert' ? 'hint.coneInsertEntrance' : 'hint.coneOuterEntrance') : (p.mode === 'insert' ? 'hint.mountBore' : 'hint.mountOutside');
      if (p.shape === 'cone' && p.stop !== 'none') {
        labelKey = p.mode === 'insert' ? 'controls.nominalInsertEntrance' : 'controls.nominalOuterEntrance';
        hintKey = 'hint.coneStopEntrance';
      }
      break;
    case 'diameterEnd':
      labelKey = p.mode === 'insert' ? 'controls.endInsert' : 'controls.endOuter';
      hintKey = p.mode === 'insert' ? 'hint.coneInsertEnd' : 'hint.coneOuterEnd';
      if (p.shape === 'cone' && p.stop !== 'none') {
        labelKey = p.mode === 'insert' ? 'controls.nominalInsertEnd' : 'controls.nominalOuterEnd';
        hintKey = 'hint.coneStopEnd';
      }
      break;
    case 'clearance': hintKey = p.shape === 'cone' ? (p.mode === 'insert' ? 'hint.insertConeClearance' : 'hint.outerConeClearance') : p.mode === 'insert' ? 'hint.insertClearance' : 'hint.outerClearance'; break;
    case 'mountLength': hintKey = integral ? (p.mode === 'insert' ? 'hint.insertLength' : 'hint.outerLength') : 'hint.cartridgeMountLength'; break;
    case 'frameDepth':
      if (p.construction === 'visor') { labelKey = 'field.cartridgeFrontLip'; hintKey = 'hint.cartridgeFrontLip'; }
      break;
    case 'lensRecess':
      labelKey = p.construction === 'retainer' ? 'field.lensSeatReference' : !integral || p.stop !== 'none' ? 'field.lensRecess' : 'field.lensNominal';
      hintKey = p.construction === 'retainer' ? 'hint.lensSeatReference' : !integral ? 'hint.lensFrontReference' : p.stop !== 'none' ? 'hint.lensStopReference' : 'hint.lensNominal';
      break;
    case 'cartSizing': hintKey = p.construction === 'visor' ? (p.calculation === 'housing' ? 'hint.cartSizingVisor' : 'hint.cartSizingVisorPrevious') : 'hint.cartSizingPlug'; break;
    case 'frontFace': hintKey = p.frontFace === 'flush' && Number.isFinite(p.diameter) ? 'hint.frontFaceFlush' : 'hint.frontFace'; break;
  }
  if (extendedRing(p)) {
    switch (field.key) {
      case 'bridge': hintKey = 'hint.cartBridge'; break;
      case 'oRingCount': if (p.mode === 'slotted') hintKey = 'hint.cartAuxiliary'; break;
      case 'oRingSecondPosition': if (p.mode === 'slotted') hintKey = 'hint.cartSecondRing'; break;
      case 'height': hintKey = 'hint.cartridgeDepth'; break;
      case 'openingMode': labelKey = 'field.ringSizing'; hintKey = 'hint.ringSizing'; break;
      case 'cartridgeRim': labelKey = 'field.cartridgeRim'; hintKey = 'hint.effectiveRing'; break;
      case 'opticalDiameter': labelKey = 'field.gridDiameter'; hintKey = 'hint.gridDiameter'; break;
      case 'gridStandOff': labelKey = 'field.ringExtension'; hintKey = p.construction === 'visor' ? 'hint.ringExtension' : 'hint.plugExtension'; break;
      case 'cartridgeOverlap': labelKey = 'field.ringSupport'; hintKey = p.construction === 'visor' ? 'hint.ringSupport' : 'hint.plugBearing'; break;
      case 'cartSizing': hintKey = p.mode === 'sleeve' && p.construction === 'retainer' ? 'hint.sleevePlugSizing' : 'hint.extendedSizing'; break;
      case 'sleeveFrontGap':
        labelKey = p.construction === 'visor' ? 'field.sleeveVisorGap' : 'field.sleeveSeatGap';
        hintKey = p.construction === 'visor' ? 'hint.sleeveVisorGap' : 'hint.sleeveSeatGap';
        break;
      case 'visorRimOpening': hintKey = 'hint.ringOpening'; break;
    }
    if (p.shape === 'cone') {
      if (field.key === 'frontFace') hintKey = 'hint.faceA2';
      if (field.key === 'cartSizing' && p.mode === 'sleeve' && p.construction === 'retainer') hintKey = 'hint.plugConeSizing';
      if (field.key === 'diameterEnd' && !insert) hintKey = 'hint.outerCartEnd';
    }
    if (insert) {
      if (field.key === 'diameter') hintKey = 'hint.insertCartBore';
      if (field.key === 'diameterEnd') hintKey = recessed ? 'hint.insertBottom' : 'hint.insertTip';
      if (field.key === 'mountLength') {
        labelKey = recessed ? 'field.recessLength' : 'field.insertionLength';
        hintKey = recessed ? 'hint.recessLength' : 'hint.insertionLength';
      }
      if (field.key === 'flangeWidth') hintKey = 'hint.plugFlange';
      if (field.key === 'lensRecess') {
        labelKey = recessed ? 'field.recessLens' : 'field.mouthLens';
        hintKey = recessed ? 'hint.recessLens' : 'hint.mouthLens';
      }
      if (field.key === 'oRingCount') hintKey = 'hint.insertCartRings';
      if (field.key === 'oRingPosition') hintKey = 'hint.cartRingPosition';
      if (field.key === 'skirt') labelKey = 'field.insertWall';
      if (field.key === 'cartSizing') hintKey = recessed ? 'hint.recessSizing' : 'hint.insertPlugSizing';
    }
    if (recessed) {
      if (field.key === 'frontFace') {
        labelKey = 'field.bottomSeat';
        hintKey = p.shape === 'cone' ? 'hint.bottomFaceA2' : 'hint.bottomFace';
      }
      if (field.key === 'visorRimOuter') { labelKey = 'field.bottomOuter'; hintKey = 'hint.bottomOuter'; }
      if (field.key === 'visorRimOpening') { labelKey = 'field.bottomOpening'; hintKey = 'hint.bottomOpening'; }
      if (field.key === 'skirt') hintKey = 'hint.recessWall';
      if (field.key === 'gridStandOff') hintKey = 'hint.bottomExtension';
      if (field.key === 'frameDepth') hintKey = 'hint.bottomLip';
    }
  }
  if (threaded(p)) {
    if (['diameter', 'diameterEnd'].includes(field.key)) {
      labelKey = insert ? 'field.threadMinor' : 'field.threadMajor';
      if (p.shape === 'cone') {
        const first = field.key === 'diameter';
        const rear = first !== insert;
        const nominal = p.stop !== 'none' && !rear;
        labelKey = insert
          ? (rear ? 'field.threadMinorRear' : nominal ? 'field.threadMinorNominal' : 'field.threadMinorMouth')
          : (rear ? 'field.threadMajorRear' : nominal ? 'field.threadMajorNominal' : 'field.threadMajorFront');
      }
      if (p.shape === 'cylinder') hintKey = insert ? 'hint.threadMinor' : 'hint.threadMajor';
    }
    if (field.key === 'clearance') hintKey = insert ? 'hint.threadInsertFit' : 'hint.threadOuterFit';
    if (field.key === 'mountLength' && insert && integral) hintKey = 'hint.threadLength';
    if (field.key === 'skirt') hintKey = 'hint.threadWall';
    if (!insert && ['frontFace', 'visorRimOuter'].includes(field.key)) hintKey = 'hint.threadFace';
  }
  /** @type {Record<string, string | undefined>} */
  const symbols = measurementSymbols(p);
  const symbol = symbols[field.key], unit = fieldUnit(field.key);
  const name = t(labelKey) + (unit ? ` (${t('unit.' + unit)})` : '');
  let hint = hintKey ? t(hintKey, { diameter: p.diameter }) : '';
  if (hintKey === 'hint.coneStopEntrance' || hintKey === 'hint.coneStopEnd')
    hint = t(insert ? 'guide.stopIn' : 'guide.stopOut') + ' ' + hint;
  if (threaded(p) && p.shape === 'cone' && ['diameter', 'diameterEnd'].includes(field.key))
    hint += ' ' + t(insert ? 'hint.threadMinor' : 'hint.threadMajor');
  if (threaded(p) && field.key === 'frontFace' && !insert && p.frontFace === 'flush') {
    const diameter = faceLimit(p);
    if (diameter > 0) hint += ' ' + t('hint.threadFaceValue', { diameter });
  }
  if (field.key === 'ribHeight' && withRibs(p) && Number.isFinite(crestFit(p))) hint += ' ' + ribFitText(crestFit(p), t);
  if (field.key === 'lensRecess' && p.calculation === 'legacy') hint += ' ' + t('hint.legacyLensDirection');
  return { field: field.key, symbol, unit, labelKey, hintKey, label: symbol ? `${symbol} · ${name}` : name, hint };
}

/** @param {number} fit @param {Translate} t */
export function ribFitText(fit, t) {
  return t(fit < 0 ? 'summary.ribInterference' : fit > 0 ? 'summary.ribClearance' : 'summary.ribContact', { amount: Math.abs(fit) });
}

/** @param {string} key @param {Work} p @param {Translate} t */
export function groupLabel(key, p, t) {
  if (key === 'group.retention' && p.mode === 'slotted') return t('group.auxiliary');
  if (key === 'group.stop') return t(p.stop === 'shoulder' ? 'option.stop.shoulder' : 'option.stop.flange');
  if (extendedRing(p) && key === 'group.reference') return t('group.lens');
  return t(key);
}

// Summaries describe the current inputs, never the previous worker result.
/** @param {string} key @param {Work} p @param {Translate} t */
export function groupSummary(key, p, t) {
  /** @param {string} label @param {number | null | undefined} n */
  const value = (label, n) => Number.isFinite(n) ? t(label, { value: n }) : '';
  /** @param {(string | false)[]} parts */
  const pair = (...parts) => parts.filter(Boolean).join(' · ');
  switch (key) {
    case 'group.thread':
      return pair(value('controls.pitch', p.threadPitch), t(p.threadHand === 'left' ? 'option.threadLeft' : 'option.threadRight'));
    case 'group.sleeve':
      return pair(value('controls.sleeve', p.sleeveThickness),
        p.ribCount === 0 ? t('controls.smooth') : value(p.ribCount === 1 ? 'controls.oneRib' : 'controls.ribs', p.ribCount),
        p.interference && t('field.interference'));
    case 'group.slots':
      return pair(value(p.slotCount === 1 ? 'controls.oneSlot' : 'controls.slots', p.slotCount), value('controls.slotWidth', p.slotWidth));
    case 'group.retention':
      if (p.oRingCount === 'none') return t('option.clampOnly');
      return pair(t(p.oRingCount === 'one' ? 'option.oneRing' : p.shape === 'cone' ? 'option.twoConeRings' : 'option.twoRings'),
        value('controls.cord', p.oRingSection));
    case 'group.cartridge': {
      const sizing = p.cartSizing === 'fixed' ? value('controls.fixedDiameter', p.cartDiameter) : t('controls.autoDiameter');
      const ring = p.openingMode === 'custom' ? value('controls.grid', p.opticalDiameter) : value('controls.ring', p.cartridgeRim);
      return pair(extendedRing(p) ? ring : sizing, value('controls.play', p.cartridgeAxialPlay));
    }
    case 'group.plugMount':
      return pair(value('controls.depth', p.retainerLength), value('controls.interference', p.retainerInterference));
    case 'group.fits':
      return pair(p.mode !== 'sleeve' && !threaded(p) && value('controls.clearance', p.clearance),
        p.mountLength > 0 && value('controls.wall', p.skirt),
        p.construction === 'integral' && value('controls.rim', p.rim),
        p.construction === 'visor' && value('controls.frontLip', p.frameDepth));
    case 'group.stop':
      return p.stop === 'none' ? value('controls.flange', p.flangeWidth) : value('controls.stopPosition', p.stopPosition);
    case 'group.reference':
      return pair(!extendedRing(p) && (p.openingMode === 'auto' ? t('controls.autoAperture') : value('controls.aperture', p.opticalDiameter)),
        p.lensRecess == null ? t('controls.lensUnknown') : value('controls.lens', p.lensRecess));
    case 'group.perimeterPolicy':
      // Imported values may be invalid until the user corrects the selection.
      if (!VALUES.segments.includes(p.segments) || !VALUES.perimeterPolicy.includes(p.perimeterPolicy)) return t('controls.fix');
      return pair(t('option.segments.' + p.segments), t('option.perimeterPolicy.' + p.perimeterPolicy));
    default:
      return '';
  }
}

/** @param {Work} p @param {Translate} t @param {(field:Field) => ReturnType<typeof fieldPresentation>} present */
export function measurementGuideData(p, t, present = f => fieldPresentation(f, p, t)) {
  const inside = p.mode === 'insert', cone = p.shape === 'cone', stop = p.stop !== 'none';
  const face = p.construction === 'visor';
  const rim = onRim(p);
  const fields = guideFields(p);
  const caption = stop ? (cone ? 'guide.coneWithStop' : 'guide.withStop')
    : rim ? 'guide.onRim'
    : inside ? (face ? 'guide.recess' : p.construction === 'retainer' ? 'guide.insertPlug' : 'guide.insertTube')
    : p.mode === 'sleeve' ? 'guide.liner' : p.mode === 'slotted' ? 'guide.clamped' : 'guide.skirt';
  const orientation = cone ? t(stop ? (inside ? 'guide.stopIn' : 'guide.stopOut')
    : inside ? 'guide.boreEnds' : 'guide.coneOuter') : '';
  return { onRim: rim, measurements: fields.map(f => ({ ...present(f),
    value: p[f.key] })), caption: t(caption), orientation };
}

/** @param {Work} p @param {Translate} t @param {(field:Field) => ReturnType<typeof fieldPresentation>} present */
export function guideProjection(p, t, present = f => fieldPresentation(f, p, t)) {
  const details = Object.fromEntries(Object.entries(detailFields(p)).map(([key, ids]) =>
    [key, ids.map(id => present(fieldFor(id)))]));
  return { data: measurementGuideData(p, t, present), planes: measurementPlanes(p), details };
}

/** @param {Work} p */
export function threadGuide(p) {
  if (p.retention !== 'threaded') return null;
  const { flank, lowFlat } = threadSection(p);
  if (![p.threadPitch, p.threadDepth, p.threadFlat, p.threadAngle, flank, lowFlat].every(positive) ||
      p.threadAngle >= 180) return null;
  const scale = Math.min(84 / p.threadPitch, 60 / p.threadDepth);
  const female = p.mode === 'insert';
  const step = scale * p.threadPitch, flat = scale * p.threadFlat, run = scale * flank;
  const bottom = 115, top = bottom - scale * p.threadDepth;
  return { female, step, flat, run, top, bottom, left: 154 - step, right: 154 + step,
    level: female ? top : bottom, crest: female ? bottom : top, width: female ? scale * lowFlat : flat };
}
