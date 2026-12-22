import { createTranslator, getLanguage } from './i18n.js';
import { numberText } from './diagnostics.js';

// A signed fraction of the available stroke. Only the section moves.
export function displacement(travel, lateral, axial) {
  const x = travel.radial * lateral / 100;
  const z = (axial < 0 ? -travel.low : travel.high) * axial / 100;
  return { x, z };
}

export function assemblyItems(model, dimensions, offset = { x: 0, z: 0 }, language = getLanguage()) {
  const { audit: a, dimensions: d, parameters: p } = model;
  const t = createTranslator(language);
  const items = [];
  function include(id, detail, props) {
    const item = dimensions.find(i => i.id === id);
    if (item) items.push({ ...item, detail, ...props });
  }
  if (a.travel) {
    const { x, z } = offset;
    const { radial, low, high } = a.travel;
    const { back, first } = a.loading;
    const sign = x < 0 ? -1 : 1;
    const radius = d.cartridgeDiameter / 2;
    const tip = d.gridStart + p.height;
    const side = x + sign * radius;
    const gap = Math.max(0, radial - Math.abs(x));
    const order = first === 'rings' ? t('audit.beforeRings') : first === 'sleeve' ? t('audit.beforeLiner') :
      back ? t('audit.fromBack') : t('audit.fromFront');
    const loading = order + ' ' + t('audit.passage', a.loading);
    include('play', loading, { title: 'sidePlay', moving: true, from: side, to: side + sign * gap,
      at: d.gridStart + p.height / 2 + z, value: gap });
    const limit = t('audit.stroke', { low, high });
    const moving = (front, remaining, plane) => {
      const bearing = front ? d.frontBearing ?? d.tipBearing : d.rearBearing ?? d.seatBearing;
      const at = x + radius - (bearing ?? d.frameActual) / 2;
      include('cartridgeAxialPlay', limit, { id: front ? 'frontPlay' : 'rearPlay',
        title: front ? 'frontPlay' : 'rearPlay', moving: true, value: remaining,
        from: plane + z, to: plane + (front ? high : low), at });
    };
    moving(false, z - low, d.ringStart);
    moving(true, high - z, tip);
    for (const id of ['rearBearing', 'frontBearing', 'seatBearing', 'tipBearing'])
      include(id, t('audit.bearing', { min: p.cartridgeOverlap }));
    if (a.plug) include('plugFit', t('audit.plug', a.plug));
    include('shifted', t('audit.shift'));
  }
  const entry = a.entry == null ? '' : ' ' + t('audit.entry', { margin: a.entry });
  if (a.thread) include('threadSpan', t('audit.thread', { ...a.thread, gap: p.clearance / 2 }));
  else include('fitGap', t(p.clearance === 0 ? 'audit.contact' : 'audit.nominal') + entry);
  for (const id of ['innerFit', 'outerFit', 'ribFit']) {
    const item = dimensions.find(i => i.id === id);
    if (!item) continue;
    const text = t(item.value < 0 ? 'audit.squeeze' : item.value === 0 ? 'audit.contact' : 'audit.nominal');
    include(id, text + (id === 'outerFit' ? entry : '') +
      (a.transit ? ' ' + t('audit.transit', { amount: a.transit }) : ''));
  }
  if (a.land != null) for (const id of ['grooveWall0', 'grooveWall1'])
    include(id, t('audit.land', { length: a.land, squeeze: p.oRingSqueeze }));
  if (a.bandMargin != null) include('clampWidth', t('audit.band', { margin: a.bandMargin }));
  include('engaged', t('audit.stop'));
  if (a.shoulder != null) include('stopOpening', t('audit.shoulder', { width: a.shoulder }));
  if (a.flange != null) include('flangeWidth', t('audit.flange', { width: a.flange }));
  include('gridGap', t('audit.lens'), { lensLimit: true });
  include('tipGap', t('audit.lens'));
  return items;
}

export function pairResult(pair, language = getLanguage()) {
  const t = createTranslator(language);
  if (!pair.interference) return t('audit.clear');
  return t(pair.kind === 'plug' ? 'audit.press' : 'audit.liner',
    { volume: numberText(pair.volume, language) });
}
