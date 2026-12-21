import { createTranslator, getLanguage, errorMessage } from './i18n.js';
import { needsRingStop, ringStopError } from './o-ring.js';
import { threaded, femaleDepth } from './thread.js';
import { extendedRing } from './designs.js';
import { crestFit, withRibs } from './sleeve-ribs.js';

export const MEASUREMENT_SYMBOLS = Object.freeze({ diameter: 'A', diameterEnd: 'A2', visorRimOuter: 'B', visorRimOpening: 'C', mountLength: 'L', stopPosition: 'P' });
export const measurementSymbols = p => ({ ...MEASUREMENT_SYMBOLS, diameter: p.shape === 'cone' ? 'A1' : 'A' });

const LINEAR_FIELDS = new Set([
  'threadPitch', 'threadDepth', 'threadFlat', 'threadRunout', 'threadRelief',
  'diameter', 'diameterEnd', 'visorRimOuter', 'visorRimOpening', 'mountLength',
  'sleeveThickness', 'ribHeight', 'ribWidth', 'clampWidth', 'hexSize', 'wall', 'height', 'clearance',
  'innerFit', 'outerFit', 'cartridgeClearance', 'cartridgeAxialPlay', 'retainerInterference',
  'rim', 'cartridgeRim', 'skirt', 'frameDepth', 'cartridgeOverlap', 'cartridgeBodyWall',
  'opticalDiameter', 'lensRecess', 'cartDiameter', 'gridStandOff', 'chamfer',
  'stopPosition', 'stopThickness', 'stopOpening', 'flangeWidth', 'sleeveFrontGap',
  'lipWidth', 'lipThickness', 'slotWidth', 'bridge', 'slotLength', 'clampPosition',
  'clampRecess', 'cartridgeSeat', 'retainerThickness', 'retainerLength', 'retainerChamfer',
  'residualWidth', 'couponLength', 'oRingID', 'oRingSecondID', 'oRingSection', 'oRingPosition', 'oRingSecondPosition',
]);
export const fieldUnit = key => LINEAR_FIELDS.has(key) ? 'mm'
  : ({ threadAngle: 'degrees', threadStarts: 'starts', rotation: 'degrees', slotCount: 'slots', ribCount: 'ribs', segments: 'segments', oRingSqueeze: 'percent' })[key] || null;

/** One definition for form labels, measurement drawings and error field names. */
export function fieldPresentation(field, p, language = getLanguage()) {
  const t = createTranslator(language), integral = p.construction === 'integral';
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
      if (p.shape === 'cylinder') hintKey = insert ? 'hint.threadMinor' : 'hint.threadMajor';
    }
    if (field.key === 'clearance') hintKey = insert ? 'hint.threadInsertFit' : 'hint.threadOuterFit';
    if (field.key === 'mountLength' && insert && integral) hintKey = 'hint.threadLength';
    if (field.key === 'skirt') hintKey = 'hint.threadWall';
    if (!insert && ['frontFace', 'visorRimOuter'].includes(field.key)) hintKey = 'hint.threadFace';
  }
  const symbol = measurementSymbols(p)[field.key], unit = fieldUnit(field.key);
  const name = t(labelKey) + (unit ? ` (${t('unit.' + unit)})` : '');
  let hint = hintKey ? t(hintKey, { diameter: p.diameter }) : '';
  if (threaded(p) && field.key === 'frontFace' && !insert && p.frontFace === 'flush') {
    const diameter = (p.shape === 'cone' ? p.diameterEnd : p.diameter) - 2 * femaleDepth(p);
    if (diameter > 0) hint += ' ' + t('hint.threadFaceValue', { diameter });
  }
  if (field.key === 'ribHeight' && withRibs(p) && Number.isFinite(crestFit(p))) hint += ' ' + ribFitText(crestFit(p), t);
  if (field.key === 'lensRecess' && p.calculation === 'legacy') hint += ' ' + t('hint.legacyLensDirection');
  return { field: field.key, symbol, unit, labelKey, hintKey, label: symbol ? `${symbol} · ${name}` : name, hint };
}

export function ribFitText(fit, t) {
  return t(fit < 0 ? 'summary.ribInterference' : fit > 0 ? 'summary.ribClearance' : 'summary.ribContact', { amount: Math.abs(fit) });
}

export function groupLabel(key, p, language = getLanguage()) {
  const t = createTranslator(language);
  if (key === 'group.retention' && p.mode === 'sleeve') return t('group.sleeve');
  if (key === 'group.retention' && p.mode === 'slotted') return t('group.auxiliary');
  if (key === 'group.mountLength') {
    if (p.mode === 'slotted') return t('group.slots');
    if (p.mode === 'sleeve') return t('group.linerEntry');
    if (p.construction !== 'integral') return t('group.bodyEntry');
  }
  if (extendedRing(p) && key === 'group.reference') return t('group.lens');
  if (key === 'group.reference') return t(p.construction === 'integral' ? 'group.optics' : 'group.reference');
  return t(key);
}

export function measurementGuideData(p, language = getLanguage()) {
  const t = createTranslator(language);
  const inside = p.mode === 'insert' && p.construction !== 'integral';
  const fields = p.shape === 'cone' ? ['diameter', 'diameterEnd', 'mountLength'] : inside ? ['diameter', 'mountLength'] : ['diameter'];
  if (p.construction === 'visor') {
    if (p.frontFace !== 'flush') fields.push('visorRimOuter');
    fields.push('visorRimOpening');
  }
  if (p.shape === 'cone' && p.stop !== 'none') fields.push('stopPosition');
  const threadedFace = threaded(p) && p.position === 'external' && p.construction === 'visor';
  return { measurements: fields.map(key => fieldPresentation({ key, label: 'field.' + key }, p, language)),
    caption: threadedFace ? t('guide.threadFace') : inside ? t(p.construction === 'visor' ? 'guide.recess' : 'guide.insertPlug')
      : t(p.shape === 'cone' ? (p.stop !== 'none' ? 'guide.coneWithStop' : 'guide.cone') : p.construction === 'visor' && p.frontFace === 'flush' ? 'guide.flushFace' : 'guide.measured'),
    orientation: p.shape === 'cone' ? t(inside ? 'guide.boreEnds' : p.mode === 'insert' ? 'guide.coneInsert' : p.construction === 'visor' ? 'guide.outerFace' : 'guide.coneOuter') : '' };
}

export function fieldErrorMessage(error, p, fields, language = getLanguage()) {
  const labels = Object.fromEntries(fields.map(field => [field.key, fieldPresentation(field, p, language).label]));
  const calculated = { slotLength: p.slotSizing === 'auto', clampPosition: p.clampSizing === 'auto', chamfer: p.chamferMode === 'auto', stopOpening: p.shoulderSizing === 'auto' };
  const describe = issue => ({ ...issue,
    ...(['error.numeric', 'error.positive', 'error.nonnegative'].includes(issue?.code) && calculated[issue?.params?.field] ? { code: 'error.computedDimension' } : {}),
    ...(issue?.code === 'error.bearingSpace' && p.construction === 'visor' ? { code: p.mode === 'insert' ? 'error.recessWall' : p.frontFace === 'flush' ? (p.shape === 'cone' ? 'error.coneBearing' : 'error.flushBearingSpace') : 'error.frontBearingSpace' } : {}),
    ...(issue?.code === 'error.frontSurface' && p.frontFace === 'flush' ? { code: 'error.frontSurfaceFlush' } : {}),
    params: { ...issue?.params, ...(issue?.params?.field ? { field: labels[issue.params.field] || issue.params.field } : {}) },
    ...(threaded(p) && p.mode === 'outer' && ['error.frontSurface', 'error.cartConeFace'].includes(issue?.code) ? { code: 'error.threadFace' } : {}),
    ...(issue?.cause ? { cause: describe(issue.cause) } : {}) });
  return errorMessage(describe(error), language);
}
