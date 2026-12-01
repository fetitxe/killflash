import { PALETTE } from './palette.js';
export const NS = 'http://www.w3.org/2000/svg';
export function polygonPath(polygons) { return polygons.map(poly => `M${poly.map(([x, y]) => `${x},${-y}`).join('L')}Z`).join(''); }
export function svgElement(name, attrs = {}) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}
/** Orthographic projection computed by Manifold from the final 3D solids. */
export function createFallback(container) {
  const svg = svgElement('svg', { class: 'fallback-plan', role: 'img', 'aria-label': 'Proyección en planta de los sólidos reales. WebGL no disponible.' });
  container.append(svg);
  let model, options = { body: true, sleeve: true, separated: false };
  function draw() {
    if (!model) return; svg.replaceChildren(); const radius = model.stats.diameter / 2, margin = radius * 0.2;
    const shift = options.separated && model.pieces.length > 1 ? model.stats.diameter * 1.15 : 0;
    svg.setAttribute('viewBox', `${-radius - margin} ${-radius - margin} ${2 * (radius + margin) + shift} ${2 * (radius + margin)}`);
    for (const c of model.pieces) {
      if (!options[c.id]) continue;
      const x = c.id === 'sleeve' ? shift : 0;
      svg.append(svgElement('path', { d: polygonPath(c.plan), transform: `translate(${x} 0)`, 'fill-rule': 'evenodd', fill: c.color, stroke: PALETTE.carbon, 'stroke-width': radius * 0.002 }));
    }
  }
  return { setMesh(data) { model = data; draw(); }, setOptions(value) { options = { ...options, ...value }; draw(); }, setView() {}, setEdges() {}, dispose() { svg.remove(); } };
}
/** Meridional section Y=0 of the exact final solid (including grid walls). */
export function drawSection(container, model) {
  container.replaceChildren();
  const svg = svgElement('svg', { role: 'img', 'aria-label': 'Sección longitudinal real por Y=0. Rejilla Z=0..H, acople hacia Z negativo.' });
  const p = model.parameters, half = model.stats.diameter / 2;
  const minZ = Math.min(model.stats.minZ, p.lensKnown ? -p.lensDistance : model.stats.minZ), maxZ = model.stats.maxZ;
  svg.setAttribute('viewBox', `${-half - 4} ${minZ - 4} ${2 * half + 8} ${maxZ - minZ + 8}`);
  for (const c of model.pieces) svg.append(svgElement('path', { d: polygonPath(c.longitudinal), 'fill-rule': 'evenodd', fill: c.color, stroke: PALETTE.carbon, 'stroke-width': 0.08 }));
  svg.append(svgElement('line', { x1: -half - 2, x2: half + 2, y1: 0, y2: 0, stroke: PALETTE.oxide, 'stroke-width': 0.15, 'stroke-dasharray': '0.6 0.5' }));
  if (p.lensKnown) svg.append(svgElement('line', { x1: -model.dimensions.opticalFree / 2, x2: model.dimensions.opticalFree / 2, y1: -p.lensDistance, y2: -p.lensDistance, stroke: PALETTE.olive, 'stroke-width': 0.25, 'stroke-dasharray': '0.8 0.5' }));
  container.append(svg);
}
