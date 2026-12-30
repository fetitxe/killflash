import { t, formatNumber } from './i18n.js';
import { svgElement } from './fallback.js';
import { PALETTE } from './palette.js';
import { opticalInput } from './analysis/rays.js';
import { opticalJobs, map } from './optical-view.js';
import { curveProjection, opticalProjection } from './ui/optics.js';
import { describeOptics } from './ui/comparison.js';
import { label, table, node, number } from './comparison-table.js';

function plot(results, samples, isolated, select) {
  const key = isolated ? 'angular' : 'net';
  const curves = results.map((r,i) => curveProjection(samples[i], r));
  const end = Math.max(...curves.map(c => c.end));
  const svg = svgElement('svg', { viewBox: '0 0 400 184', role: 'img', 'aria-label': label('curve') });
  const x = angle => 36 + angle / end * 340;
  const y = percent => 148 - 1.34 * percent;
  function text(cx, cy, value, anchor = 'middle') {
    const item = svgElement('text', { x: cx, y: cy, 'text-anchor': anchor, 'font-size': 11 });
    item.textContent = value;
    svg.append(item);
  }
  for (let i = 0; i <= 4; i++) {
    const a = i * end / 4, p = i * 25;
    text(x(a), 169, formatNumber(a, 2) + '°');
    text(32, y(p) + 4, p + '%', 'end');
    svg.append(svgElement('line', { x1: 36, x2: 376, y1: y(p), y2: y(p), stroke: '#cdd2cb' }));
  }
  const pos = x(results[0].angle);
  svg.append(svgElement('line', { x1: pos, x2: pos, y1: 14, y2: 148, stroke: PALETTE.carbon, 'stroke-dasharray': '2 3' }));
  const rows = document.createElement('table');
  rows.className = 'sr-only';
  rows.createTHead().insertRow().append(node('th', label('title')), node('th', t('opt.angle')), node('th', t('opt.through')));
  const body = rows.createTBody();
  curves.forEach(({ points, end: limit }, i) => {
    const r = results[i], color = i ? PALETTE.oxide : PALETTE.olive;
    const percent = v => 100 * v[key] / r.aperture;
    const path = points.map(v => [x(v.angle), y(percent(v))]);
    if (limit < end) path.push([x(end),y(0)]);
    svg.append(svgElement('polyline', { fill: 'none', points: path.join(' '),
      stroke: color, 'stroke-width': i ? 2 : 3, 'stroke-dasharray': i ? '6 3' : 'none' }));
    svg.append(svgElement('circle', { cx: pos, cy: y(percent(r)), r: i ? 3 : 5, fill: color }));
    for (const v of points) body.insertRow().append(node('th', 'AB'[i]), node('td', number(v.angle) + '°'),
      node('td', number(percent(v)) + ' %'));
  });
  svg.onclick = event => {
    const pt = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    select(Math.min(end, Math.max(0, (pt.x - 36) * end / 340)));
  };
  return [svg, rows];
}

export function opticalView(content, models, state) {
  const panel = node('div', '', 'cmp-optics');
  const slider = (key, max, step) => `<label>${t('opt.' + key)} <output></output>
    <input id="cmp-${key}" type="range" min="0" max="${max}" step="${step}" value="${state[key]}"></label>`;
  panel.innerHTML = `<div class="cmp-sliders">
    ${slider('angle', 89.9, .1)}${slider('azimuth', 359, 1)}
    <select aria-label="${t('opt.show')}"><option>${t('opt.assembly')}</option><option>${t('opt.grid')}</option></select>
    <button>${t('opt.reset')}</button>
  </div>
  <div role="status"></div>
  <div class="cmp-plots"><div class="cmp-maps"></div><div class="cmp-chart"></div></div>
  <div class="cmp-values"></div>`;
  content.append(panel);
  const [angle, azimuth] = panel.querySelectorAll('input');
  const select = panel.querySelector('select'), status = panel.querySelector('[role=status]');
  const maps = panel.querySelector('.cmp-maps'), curve = panel.querySelector('.cmp-chart');
  const values = panel.querySelector('.cmp-values');
  const channels = [...new Set(models)].map(model => ({ model, input: opticalInput(model), jobs: opticalJobs() }));
  const pair = models.map(m => channels.find(c => c.model === m));
  const radius = Math.max(...models.map(m => m.grid.radius));
  let timer, revision = 0;
  function render() {
    if (!channels.every(c => c.result)) return;
    const results = pair.map(c => c.result);
    const isolated = state.isolated;
    const layer = t(isolated ? 'opt.grid' : 'opt.assembly');
    maps.replaceChildren(...results.map((r,i) => {
      const area = opticalProjection(r, isolated), target = node('div', ''), block = node('div', '');
      map(models[i].grid, r, area, target, radius);
      const ratio = formatNumber(100 * area.clear / area.reference, 2);
      block.append(node('b', 'AB'[i] + ' · ' + ratio + ' %', i ? 'cmp-b' : 'cmp-a'), target,
        node('span', number(area.clear) + ' mm²'));
      return block;
    }));
    const notes = [label('optics'), t('opt.reading')];
    if (Math.abs(results[0].aperture - results[1].aperture) > 1e-8) notes.unshift(label('apertures'));
    if (!isolated) {
      notes.push(t('opt.mounting'));
      const unknown = results.flatMap((r,i) => r.rim ? [] : ['AB'[i]]);
      if (unknown.length) notes.push(unknown.join(' + ') + ' · ' + t('opt.unknown'));
    }
    const metrics = results.map((r,i) => describeOptics(r,t,models[i]));
    const order = results.map((r,i) => r.losses.length
      ? 'AB'[i] + ' · ' + r.losses.map(loss => t('opt.' + loss.key)).join(' → ') : '');
    values.replaceChildren(node('p', notes.join(' ')), table(metrics),
      ...(order.some(Boolean) ? [node('p', t('opt.order')), ...order.filter(Boolean).map(s => node('div', s))] : []),
      node('p', label('angleHelp') + ' ' + t('opt.note')));
    if (!channels.every(c => c.samples)) return;
    status.textContent = '';
    curve.replaceChildren(node('b', layer + ' · ' + label('curve')),
      node('div', label('axis')), ...plot(results, pair.map(c => c.samples), isolated, n => { angle.value = n; refresh(); }));
  }
  function refresh() {
    clearTimeout(timer);
    const id = ++revision;
    state.angle = angle.valueAsNumber;
    state.azimuth = azimuth.valueAsNumber;
    for (const slider of [angle, azimuth]) {
      const text = number(slider.valueAsNumber) + '°';
      slider.previousElementSibling.value = text;
      slider.setAttribute('aria-valuetext', text);
    }
    const options = { angle: state.angle, azimuth: state.azimuth, radial: 0, direction: 0, axial: 0 };
    for (const c of channels) {
      c.jobs.cancel();
      c.result = undefined;
      if (c.azimuth !== state.azimuth) c.samples = undefined;
    }
    for (const block of [maps, curve, values]) block.replaceChildren();
    status.textContent = t('opt.working');
    timer = setTimeout(() => {
      for (const c of channels) {
        if (id !== revision) break;
        c.jobs.run({ model: c.input, revision: id, options, report: true, chart: !c.samples, chartOnly: false }, data => {
          if (id !== revision) return;
          if (data.failed) {
            revision++;
            for (const channel of channels) channel.jobs.dispose();
            status.textContent = t('opt.failed');
            return;
          }
          if (data.result) c.result = data.result;
          if (data.samples) { c.samples = data.samples; c.azimuth = options.azimuth; }
          render();
        });
      }
    }, 100);
  }
  select.selectedIndex = +state.isolated;
  select.onchange = () => { state.isolated = !!select.selectedIndex; render(); };
  angle.oninput = azimuth.oninput = refresh;
  panel.querySelector('button').onclick = () => { angle.value = azimuth.value = 0; refresh(); };
  refresh();
  return { dispose() {
    revision++;
    clearTimeout(timer);
    for (const c of channels) c.jobs.dispose();
  } };
}
