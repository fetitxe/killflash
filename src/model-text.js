import { createTranslator, formatNumber } from './i18n.js';

/** Localize presentation metadata; all geometry buffers and parameters are shared. */
export function localizeModel(model, language) {
  const t = createTranslator(language);
  return {
    ...model,
    components: model.components.map(piece => ({ ...piece, label: t(piece.labelKey) })),
    coupons: model.coupons.map(piece => ({ ...piece, label: t(piece.labelKey) })),
    dimensions: { ...model.dimensions, mode: t(model.dimensions.mode) },
    notes: model.notes.map(note => t(note.key, note.params)),
    couponDescription: t(model.couponDescription.key, model.couponDescription.params),
  };
}
export function summaryLines(model, language) {
  const t = createTranslator(language), fmt = (n, digits = 2) => formatNumber(n, digits, language);
  const { stats: s, dimensions: d, parameters: p } = model;
  const lines = [d.mode,
    t('summary.fit', { kind: t(p.mode === 'insert' ? 'summary.insertFit' : 'summary.outerFit'), entrance: fmt(d.fitEntrance), end: fmt(d.fitEnd) }),
    t('summary.length', { mount: fmt(s.mountLength), height: fmt(s.height), total: fmt(s.totalLength) }),
    t('summary.skirt', { entrance: fmt(d.skirtOuterEntrance), end: fmt(d.skirtOuterEnd) }),
    t('summary.optical', { opening: fmt(d.opticalFree), closed: s.closedResiduals }),
    t('summary.parts', { parts: model.components.map(c => c.label).join(' + ') })];
  if (p.shape === 'cone') lines.push(t('summary.taper', { angle: fmt(d.taperDegrees) }));
  if (p.stop !== 'none') lines.push(t('summary.stop', { position: fmt(p.stopPosition), thickness: fmt(p.stopThickness), length: fmt(p.mountLength - p.stopPosition) }));
  if (p.mode === 'sleeve') lines.push(t('summary.sleeve', { gap: fmt(p.sleeveFrontGap), innerEntrance: fmt(d.sleeveInnerEntrance), innerEnd: fmt(d.sleeveInnerEnd), outerEntrance: fmt(d.sleeveOuterEntrance), outerEnd: fmt(d.sleeveOuterEnd) }));
  if (p.lensKnown) lines.push(t('summary.lens', { distance: fmt(p.lensDistance) }));
  lines.push(t('summary.mark', { height: fmt(p.markHeight, 3), depth: fmt(p.markDepth, 3) }));
  return lines;
}
export function packageNotes(model, kind, language) {
  const t = createTranslator(language), localized = localizeModel(model, language);
  const description = kind === 'probeta' ? localized.couponDescription : t('export.assembly');
  return [`Killflash · ALPHA TACTICAL · v2 · ${t(`export.${kind}`)}`, t('export.units'),
    description, ...localized.notes, t('export.references'), ''].join('\n');
}
