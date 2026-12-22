import { PALETTE } from './palette.js';
import { t } from './i18n.js';
export const NS = 'http://www.w3.org/2000/svg';
export function polygonPath(polygons) { return polygons.map(poly => `M${poly.map(([x, y]) => `${x},${-y}`).join('L')}Z`).join(''); }
export function svgElement(name, attrs = {}) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}
/** Orthographic projection computed by Manifold from the final 3D solids. */
export function createFallback(container) {
  const svg = svgElement('svg', { class: 'fallback-plan', role: 'img', 'aria-label': t('view.plan') });
  container.append(svg);
  let model, options = { body: true, sleeve: true, cartridge: true, retainer: true, separated: false };
  function draw() {
    if (!model) return; svg.replaceChildren(); const radius = model.stats.diameter / 2, margin = radius * 0.2;
    const shift = options.separated && model.pieces.length > 1 ? model.stats.diameter * 1.15 : 0;
    svg.setAttribute('viewBox', `${-radius - margin} ${-radius - margin} ${2 * (radius + margin) + shift * (model.pieces.length - 1)} ${2 * (radius + margin)}`);
    // In assembly, draw the frontmost part last: the front lip must cover the
    // cartridge frame in projection, just as it does in the WebGL view.
    const pieces = options.separated ? model.pieces : [...model.pieces].sort((a, b) => a.bounds.max[2] - b.bounds.max[2]);
    for (const [index, c] of pieces.entries()) {
      if (!options[c.id]) continue;
      const x = index * shift;
      svg.append(svgElement('path', { d: polygonPath(c.plan), transform: `translate(${x} 0)`, 'fill-rule': 'evenodd', fill: c.color, stroke: PALETTE.carbon, 'stroke-width': radius * 0.002 }));
    }
  }
  return { setMesh(data, value) { model = data; options = { ...options, ...value }; draw(); },
    setOptions(value) { options = { ...options, ...value }; draw(); },
    refreshLabels() { svg.setAttribute('aria-label', t('view.plan')); },
    setView() {}, setEdges() {}, setWireframe() {}, dispose() { svg.remove(); } };
}
/** Meridional section through the axis or the middle of a slotted sector. */
export function drawSection(container, model, sector = false) {
  container.replaceChildren();
  const svg = svgElement('svg', { role: 'img', 'aria-label': t('view.section') });
  const p = model.parameters, half = model.stats.diameter / 2;
  const minZ = Math.min(model.stats.minZ, p.lensKnown ? -p.lensDistance : model.stats.minZ), maxZ = model.stats.maxZ;
  svg.setAttribute('viewBox', `${-half - 4} ${minZ - 4} ${2 * half + 8} ${maxZ - minZ + 8}`);
  for (const c of model.pieces) {
    const cut = sector && c.sectorCut ? c.sectorCut : c.longitudinal;
    svg.append(svgElement('path', { 'data-piece': c.id, d: polygonPath(cut), 'fill-rule': 'evenodd', fill: c.color, stroke: PALETTE.carbon, 'stroke-width': 0.08 }));
  }
  svg.append(svgElement('line', { x1: -half - 2, x2: half + 2, y1: 0, y2: 0, stroke: PALETTE.oxide, 'stroke-width': 0.15, 'stroke-dasharray': '0.6 0.5' }));
  if (p.lensKnown) svg.append(svgElement('line', { x1: -model.dimensions.opticalFree / 2, x2: model.dimensions.opticalFree / 2, y1: -p.lensDistance, y2: -p.lensDistance, stroke: PALETTE.olive, 'stroke-width': 0.25, 'stroke-dasharray': '0.8 0.5' }));
  const rings = model.dimensions.oRings;
  if (rings) for (const { z, meanDiameter, h, width } of rings.grooves) for (const sign of [-1, 1]) {
    const cx = sign * meanDiameter / 2;
    svg.append(svgElement('ellipse', { cx: 0, cy: 0, transform: `matrix(1 0 ${sign * rings.slope} 1 ${cx} ${z})`,
      rx: h / 2, ry: width / 2, fill: PALETTE.oxide }));
  }
  if (model.reference) for (const sign of [-1, 1]) {
    const r = model.reference;
    svg.append(svgElement('line', { x1: sign * r.innerRadius, x2: sign * r.outerRadius, y1: r.z, y2: r.z, stroke: PALETTE.oxide, 'stroke-width': 0.3, 'stroke-dasharray': '0.6 0.4' }));
  }
  container.append(svg);
  return svg;
}
