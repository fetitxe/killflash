import { createTranslator, getLanguage, errorMessage } from './i18n.js';
import { threaded } from './domain/options.js';
import { automatic } from './domain/catalog.js';
import * as view from './ui/measurements.js';
export { ribFitText } from './ui/measurements.js';
export { fieldUnit, MEASUREMENT_SYMBOLS, measurementSymbols } from './domain/catalog.js';

export function fieldPresentation(field, p, language = getLanguage()) {
  return view.fieldPresentation(field, p, createTranslator(language));
}
export function groupLabel(key, p, language = getLanguage()) {
  return view.groupLabel(key, p, createTranslator(language));
}
export function groupSummary(key, p, language = getLanguage()) {
  return view.groupSummary(key, p, createTranslator(language));
}
export function measurementGuideData(p, language = getLanguage()) {
  return view.measurementGuideData(p, createTranslator(language));
}

export function fieldErrorMessage(error, p, fields, language = getLanguage()) {
  const labels = Object.fromEntries(fields.map(field => [field.key, fieldPresentation(field, p, language).label]));
  const describe = issue => ({ ...issue,
    ...(['error.numeric', 'error.positive', 'error.nonnegative'].includes(issue?.code) && automatic(issue?.params?.field, p) ? { code: 'error.computedDimension' } : {}),
    ...(issue?.code === 'error.bearingSpace' && p.construction === 'visor' ? { code: p.mode === 'insert' ? 'error.recessWall' : p.frontFace === 'flush' ? (p.shape === 'cone' ? 'error.coneBearing' : 'error.flushBearingSpace') : 'error.frontBearingSpace' } : {}),
    ...(issue?.code === 'error.frontSurface' && p.frontFace === 'flush' ? { code: 'error.frontSurfaceFlush' } : {}),
    params: { ...issue?.params, ...(issue?.params?.field ? { field: labels[issue.params.field] || issue.params.field } : {}) },
    ...(threaded(p) && p.mode === 'outer' && ['error.frontSurface', 'error.cartConeFace'].includes(issue?.code) ? { code: 'error.threadFace' } : {}),
    ...(issue?.cause ? { cause: describe(issue.cause) } : {}) });
  return errorMessage(describe(error), language);
}
