import { createTranslator, formatNumber, getLanguage } from './i18n.js';
import { fieldPresentation, fieldErrorMessage, fieldUnit } from './field-text.js';
import { fieldLimits } from './domain/resolution/limits.js';
import { sectionDimensions } from './ui/section.js';

const suffix = (field, t) => {
  const unit = fieldUnit(field);
  return unit ? ' ' + t('unit.' + unit) : '';
};

// Retain significant digits for small gaps and never report a positive
// residual as zero. Boundaries are displayed, not applied as new inputs.
export function numberText(value, language = getLanguage()) {
  if (value !== 0 && Math.abs(value) < 1e-6)
    return new Intl.NumberFormat(language, { notation: 'scientific', maximumSignificantDigits: 5 }).format(value);
  const rounded = Number(value.toFixed(6));
  const approx = Math.abs(rounded - value) > 1e-12 * Math.max(1, Math.abs(value));
  return (approx ? '≈' : '') + formatNumber(Object.is(value, -0) ? 0 : value, 6, language);
}

export function hintText(limits, field, language = getLanguage()) {
  const t = createTranslator(language);
  const rules = fieldLimits(limits, field);
  if (!rules.length) return '';
  const text = rules.map(r => {
    const label = r.reference ? t(r.op === '≥' ? 'predict.low' : 'predict.high') : r.op;
    return label + ' ' + numberText(r.bound, language) + suffix(field, t);
  }).join('  ·  ');
  return t('diag.current') + '  ' + text;
}

export function describeConflict(error, rule, p, fields, language = getLanguage()) {
  const t = createTranslator(language);
  const original = fieldErrorMessage(error, p, fields, language);
  if (!rule && ['error.ribCount', 'error.slotInteger', 'error.threadStarts'].includes(error.code)) {
    const value = p[error.fields[0]];
    if (Number.isFinite(value)) return { message: t('diag.now') + ' ' + numberText(value, language) + '. ' + original };
  }
  if (!rule) return { message: original };
  const { field, actual, bound, op, quantity } = rule;
  const control = fields.find(f => f.key === field);
  if (!control) return { message: original };
  const info = fieldPresentation(control, p, language);
  const name = quantity ? t('diag.' + quantity) : (info.symbol ? info.symbol + ' · ' : '') + t(info.labelKey);
  const unit = suffix(field, t);
  const fmt = n => numberText(n, language) + unit;
  const upper = op === '≤' || op === '<';
  const strict = op === '>' || op === '<';
  const delta = upper ? actual - bound : bound - actual;
  let difference;
  if (delta > 0) {
    difference = t(upper ? 'diag.above' : 'diag.below', { amount: fmt(delta) });
    if (strict) difference += ' ' + t('diag.strict');
  } else if (delta === 0 && strict) difference = t(upper ? 'diag.less' : 'diag.more');
  else difference = t('diag.precision');
  let reason = original;
  if (error.code === 'error.stopLength') reason = p.stopPosition < p.mountLength
    ? t('diag.thickness') : t('diag.position', { amount: fmt(Math.max(0, p.mountLength - p.stopPosition)) });
  if (error.code === 'error.threadProfile') reason = t(p.threadAngle >= 180 ? 'diag.angle' : 'diag.profile');
  if (error.code === 'error.slotBridge') reason = t('predict.union');
  if (upper && bound < 0 && actual >= 0 && !['innerFit', 'outerFit', 'lensRecess'].includes(field))
    difference = t('diag.negative');
  const current = fmt(actual), limit = (rule.reference ? '' : op + ' ') + fmt(bound);
  const caption = rule.reference ? 'predict.reference' : 'diag.limit';
  if (rule.reference) difference = t('predict.distance', { amount: fmt(Math.abs(actual - bound)) });
  const message = name + ' · ' + current + ' · ' + t(caption) + ' ' + limit + '. ' + difference + ' ' + reason;
  return { message, name, current, limit, caption, difference, reason, field, actual, bound, op };
}

const warnings = new Set(['note.tipAtLens', 'note.seatAtLens', 'note.flushGrid', 'note.zeroPlay',
  'note.sleeveTransit', 'note.ringBlocked']);

export function classifyNotes(model, language = getLanguage()) {
  const t = createTranslator(language), p = model.parameters;
  const warning = [], info = [];
  for (const { key, params } of model.notes) {
    if (key === 'note.mark') continue;
    (warnings.has(key) ? warning : info).push(t(key, params));
  }
  if (p.mode === 'sleeve') {
    if (p.innerFit < 0 || p.outerFit < 0 || model.dimensions.ribs?.fit < 0) warning.push(t('diag.interference'));
  } else if (p.clearance === 0) warning.push(t('diag.zero'));
  return { warning, info };
}

// All links resolve to the actual section item, including the radial (one
// side) and axial (total travel) conventions, even for a centred cartridge.
export function functionalSummary(model) {
  const { parameters: p, dimensions: d } = model;
  const { items } = sectionDimensions(model);
  const names = [
    ['fitGap', 'radial'], ['innerFit', 'innerGap'], ['outerFit', 'outerGap'],
    ['ribFit', 'ribFit'],
    ['engaged', 'engaged'], ['play', 'cartRadial'], [p.construction === 'visor' ? 'travel' : 'cartridgeAxialPlay', 'axial'],
    ['cartridgeRim', 'ring'], ['rearBearing', 'back'], ['frontBearing', 'front'],
    ['seatBearing', 'seatWidth'], ['tipBearing', 'plugWidth'], ['plugFit', 'plugGap'],
    ['continuous', 'bridge'], ['bandSpace', 'bandSpace'], ['threadSpan', 'thread'], ['gridGap', 'gap'],
    [items.some(i => i.id === 'limited') ? 'limited' : 'gridBore', 'aperture'],
    ['shifted', 'shifted'],
  ];
  if (d.oRings) {
    const index = d.oRings.grooves.findIndex(g => g.wall === d.oRings.wall);
    names.push(['grooveWall' + index, 'throat']);
  }
  return names.flatMap(([id, key]) => {
    const item = items.find(i => i.id === id);
    return item ? [{ id, key: 'diag.' + key, value: item.value }] : [];
  });
}
