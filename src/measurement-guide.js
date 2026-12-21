import { measurementGuideData } from './field-text.js';
export { MEASUREMENT_SYMBOLS, measurementSymbols } from './field-text.js';

/** A measurement schematic, deliberately independent of the generated mesh. */
export function updateMeasurementGuide(figure, p) {
  const data = measurementGuideData(p), cone = p.shape === 'cone';
  const front = p.construction === 'visor', inside = p.mode === 'insert';
  const threadFace = front && !inside && p.retention === 'threaded';
  const axial = cone || (inside && p.construction !== 'integral');
  figure.dataset.shape = p.shape;
  figure.dataset.profile = axial ? (front ? 'with-face' : 'axial') : 'end';
  figure.replaceChildren();
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', axial ? (front ? '0 0 280 279' : '0 0 280 175') : '0 0 280 120');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', [data.caption, data.orientation, ...data.measurements.map(m => m.label)].filter(Boolean).join(' '));
  const add = (tag, attrs, text) => {
    const node = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text) node.textContent = text;
    svg.append(node); return node;
  };
  const ink = 'var(--alpha-carbon)', accent = 'var(--alpha-olive)';
  const circle = (cx, r) => add('circle', { cx, cy: 58, r, fill: 'none', stroke: ink, 'stroke-width': 2 });
  const mark = (field, x, y) => {
    const m = data.measurements.find(item => item.field === field);
    add('text', { x, y, 'text-anchor': 'middle', fill: accent, 'font-size': 12, 'data-measurement': field, 'aria-label': m.label }, m.symbol);
  };
  const dimension = (x1, x2, y, field, anchor = 58) => {
    if (y !== anchor) add('path', { d: `M${x1} ${anchor}V${y}M${x2} ${anchor}V${y}`, stroke: accent, 'stroke-width': 0.6, fill: 'none' });
    add('path', { d: `M${x1} ${y - 4}v8m0 -4H${x2}m0 -4v8`, stroke: accent, fill: 'none' });
    mark(field, (x1 + x2) / 2, y - 6);
  };
  if (axial) {
    const direction = cone && Number.isFinite(p.diameter) && Number.isFinite(p.diameterEnd) ? Math.sign(p.diameterEnd - p.diameter) : 0;
    const start = 45 - 10 * direction, end = 45 + 10 * direction;
    const profile = (u0, u1, dashed = false) => {
      const r0 = start + (end - start) * u0, r1 = start + (end - start) * u1;
      add('path', { d: `M${140-r0} ${42+88*u0}L${140-r1} ${42+88*u1}M${140+r0} ${42+88*u0}L${140+r1} ${42+88*u1}`, stroke: ink, 'stroke-width': 2, fill: 'none', ...(dashed ? { 'stroke-dasharray': '4 3' } : {}) });
    };
    if (p.stop !== 'none' && Number.isFinite(p.stopPosition) && p.mountLength > 0) {
      const u = Math.max(0, Math.min(1, inside ? p.stopPosition / p.mountLength : 1 - p.stopPosition / p.mountLength));
      profile(0, u, inside); profile(u, 1, !inside);
      const y = 42 + 88 * u, r = start + (end - start) * u, origin = inside ? 42 : 130;
      add('path', { d: `M${140-r-5} ${y}H${140+r+5}M65 ${origin}V${y}M61 ${origin}H69M61 ${y}H69`, stroke: accent, fill: 'none', 'stroke-width': 0.8 });
      mark('stopPosition', 52, (origin + y) / 2 + 4);
    } else profile(0, 1);
    dimension(140-start, 140+start, 27, 'diameter', 42);
    if (cone) dimension(140-end, 140+end, 153, 'diameterEnd', 130);
    if (front) {
      const measured = p.frontFace === 'measured';
      const rim = measured ? 35 : 44;
      add('path', { d: `M${140-end} 130H119M161 130H${140+end}`, stroke: ink, 'stroke-width': 2 });
      for (const r of [44, 21, ...(threadFace ? [39] : []), ...(measured ? [rim] : [])])
        add('circle', { cx: 140, cy: 227, r, stroke: ink, fill: 'none', 'stroke-width': 1.5 });
      if (measured) dimension(140-rim, 140+rim, 186, 'visorRimOuter', 227);
      dimension(119, 161, 236, 'visorRimOpening', 227);
    }
    add('path', { d: 'M200 42H235M200 130H235M225 42V130M221 42H229M221 130H229', stroke: accent, fill: 'none', 'stroke-width': 0.8 });
    mark('mountLength', 242, 90);
  } else if (threadFace && p.frontFace === 'measured') {
    circle(65, 43); circle(65, 36); dimension(22, 108, 58, 'diameter');
    circle(205, 43); circle(205, 36); circle(205, 30); circle(205, 19);
    dimension(175, 235, 14, 'visorRimOuter'); dimension(186, 224, 82, 'visorRimOpening');
  } else if (front && p.frontFace === 'flush') {
    circle(140, 43);
    if (threadFace) circle(140, 36);
    circle(140, 24);
    dimension(97, 183, 14, 'diameter'); dimension(116, 164, 82, 'visorRimOpening');
  } else if (front) {
    circle(65, 43); dimension(22, 108, 58, 'diameter');
    circle(205, 43); circle(205, 24);
    dimension(162, 248, 14, 'visorRimOuter'); dimension(181, 229, 82, 'visorRimOpening');
  } else {
    circle(140, 45); circle(140, 32);
    dimension(inside ? 108 : 95, inside ? 172 : 185, 58, 'diameter');
  }
  const caption = document.createElement('figcaption'); caption.textContent = [data.caption, data.orientation].filter(Boolean).join(' ');
  figure.append(svg, caption);
}
