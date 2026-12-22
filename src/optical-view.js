import { svgElement, polygonPath } from './fallback.js';
import { t, formatNumber } from './i18n.js';
import { opticalOffset, opticalInput } from './optics.js';
import { workerSlot } from './worker-slot.js';

const $ = id => document.getElementById(id);
const fmt = value => formatNumber(Math.abs(value) < 0.000005 ? 0 : value, Math.abs(value) < 0.01 ? 5 : 2);
const area = value => fmt(value) + ' mm²';
const percent = (value, total) => fmt(100 * value / total) + ' %';
function text(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

function map(grid, result, isolated) {
  const { radius: r } = grid;
  const span = r * 1.15;
  const svg = svgElement('svg', { viewBox: [-span, -span, 2 * span, 2 * span].join(' '),
    role: 'img', 'aria-label': t('opt.map', { area: area(isolated ? result.angular : result.net),
      angle: result.angle, azimuth: result.azimuth }) });
  const path = (cells, cls) => svg.append(svgElement('path', { d: polygonPath(cells), class: cls, 'fill-rule': 'evenodd' }));
  svg.append(svgElement('circle', { r, class: 'opt-solid' }));
  path(grid.holes, 'opt-angle-loss');
  path(result.cells, isolated ? 'opt-open' : 'opt-obstruction');
  if (!isolated) path(result.visible, 'opt-open');
  svg.append(svgElement('circle', { r, class: 'opt-outline', 'vector-effect': 'non-scaling-stroke' }));
  if (!isolated && result.rim) {
    const { center, radius } = result.rim;
    svg.append(svgElement('circle', { cx: center[0], cy: -center[1], r: radius, class: 'opt-reference',
      'vector-effect': 'non-scaling-stroke' }));
  }
  // Azimuth marker, outside the aperture so it cannot hide any open cell.
  const arrow = svgElement('g', { transform: 'rotate(' + -result.azimuth + ') scale(' + r + ')' });
  arrow.append(svgElement('path', { class: 'opt-arrow', d: 'M1.036,-.045 L1.13,0 L1.036,.045 Z' }));
  svg.append(arrow);
  $('opt-map').replaceChildren(svg);
}

function graph(samples, result) {
  const svg = svgElement('svg', { viewBox: '0 0 342 118', role: 'img', 'aria-label': t('opt.chart') });
  const end = Math.max(samples.at(-1).angle, result.angle);
  const x = value => 37 + 279 * value / end;
  const y = value => 94 - value * 82 / result.aperture;
  const label = (cx, cy, value, anchor = 'middle') => {
    const node = svgElement('text', { x: cx, y: cy, 'text-anchor': anchor });
    node.textContent = value; svg.append(node);
  };
  for (const n of [0, 0.5, 1]) {
    const top = y(result.aperture * n);
    svg.append(svgElement('line', { x1: 37, x2: 316, y1: top, y2: top, class: 'opt-axis' }));
    label(32, top + 3, n * 100 + '%', 'end');
  }
  for (let i = 0; i <= 4; i++) label(x(end * i / 4), 110, fmt(end * i / 4) + '°');
  const points = [...samples, result].sort((a, b) => a.angle - b.angle);
  svg.append(svgElement('line', { x1: x(result.angle), x2: x(result.angle), y1: 12, y2: 94, class: 'opt-cursor' }));
  for (const key of ['angular', 'net']) {
    const pointsText = points.map(s => x(s.angle) + ',' + y(s[key])).join(' ');
    svg.append(svgElement('polyline', { points: pointsText, class: 'opt-line-' + key }));
    for (const point of points) {
      const dot = svgElement('circle', { cx: x(point.angle), cy: y(point[key]),
        r: point === result ? 3.5 : 1.8, class: 'opt-point-' + key });
      const title = svgElement('title');
      title.textContent = fmt(point.angle) + '° · ' + percent(point[key], result.aperture);
      dot.append(title); svg.append(dot);
    }
  }
  const key = text('div', '');
  key.append(text('span', t('opt.grid')), text('span', t('opt.assembly')));
  const table = document.createElement('table');
  table.className = 'sr-only';
  const head = table.createTHead().insertRow();
  for (const name of ['opt.angle', 'opt.grid', 'opt.assembly']) head.append(text('th', t(name)));
  const body = table.createTBody();
  for (const s of samples) body.insertRow().append(text('th', fmt(s.angle) + '°'),
    text('td', percent(s.angular, result.aperture)), text('td', percent(s.net, result.aperture)));
  $('opt-plot').replaceChildren(key, svg, table);
}

function breakdown(result, isolated) {
  const r = result;
  const dl = document.createElement('dl');
  const row = (key, value) => dl.append(text('dt', t('opt.' + key)), text('dd', value));
  row('aperture', area(r.aperture));
  row('web', area(r.web) + ' · ' + percent(r.web, r.aperture));
  row('normal', area(r.open) + ' · ' + percent(r.open, r.aperture));
  row('complete', String(r.total - r.partial));
  row('partial', String(r.partial));
  row('angular', area(r.angular));
  if (!isolated) {
    for (const loss of r.losses) row(loss.key, '−' + area(loss.area));
    if (r.angular > 0) row('relative', percent(r.extra, r.angular));
    row('net', area(r.net));
    if (r.rimArea) row('rimRatio', percent(r.net, r.rimArea));
  }
  const report = $('opt-values');
  report.replaceChildren(dl);
  if (!r.angular) report.append(text('p', t('opt.blocked')));
  if (!isolated && r.losses.length) {
    const main = r.losses.reduce((a, b) => a.area > b.area ? a : b);
    report.append(text('p', t('opt.limiter', { component: t('opt.' + main.key) })));
    report.append(text('p', t('opt.order')));
  }
  if (!isolated) report.append(text('p', t(r.rim ? 'opt.outline' : 'opt.unknown')));
}

// A model edit, a different angle or a view change invalidates both replies
// (the map and the optional curve), including messages already in the queue.
export function opticalJobs(spawn = () => new Worker(new URL('./optical.worker.js', import.meta.url), { type: 'module' })) {
  const slot = workerSlot(spawn, { release: worker => worker.postMessage({ release: true }) });
  function run({ model, ...request }, receive) {
    slot.run(request, receive, () => receive({ failed: true }), {
      model, more: data => request.chart && !!data.result,
    });
  }
  return { run, cancel: slot.cancel, dispose: slot.dispose };
}

export function createOpticalView(inspector) {
  const tab = $('optics'), panel = $('preview'), tools = $('optical-tools');
  const grid = $('opt-grid'), assembly = $('opt-assembly'), curve = $('opt-curve');
  const report = $('opt-report');
  const controls = ['angle', 'azimuth', 'radial', 'direction', 'axial'];
  const control = key => $('opt-' + key);
  const jobs = opticalJobs();
  let timer, model, result, samples, lastCurve, failed = false, isolated = false;
  const options = () => Object.fromEntries(controls.map(key => [key, control(key).valueAsNumber]));
  function labels() {
    const values = options(), travel = model?.travel;
    const pos = opticalOffset(travel, values);
    for (const key of controls) {
      const slider = control(key);
      const value = key === 'radial' ? formatNumber(Math.hypot(pos.x, pos.y), 5) + ' mm' :
        key === 'axial' ? formatNumber(pos.z || 0, 5) + ' mm' : formatNumber(values[key], 4) + '°';
      slider.previousElementSibling.value = value;
      slider.setAttribute('aria-valuetext', value);
    }
  }
  function render() {
    if (tools.hidden) return;
    labels();
    grid.setAttribute('aria-pressed', String(isolated));
    assembly.setAttribute('aria-pressed', String(!isolated));
    $('opt-motion').hidden = isolated || !model?.travel;
    const r = result;
    $('opt-stage').classList.toggle('opt-empty', !r);
    if (!r) {
      $('opt-net').textContent = t(!model ? 'state.pending' : failed ? 'opt.failed' : 'opt.working');
      return;
    }
    const value = isolated ? r.angular : r.net;
    $('opt-net').textContent = area(value);
    $('opt-ratio').textContent = t('opt.ratio', { ratio: percent(value, r.aperture) });
    $('opt-hidden').textContent = t('opt.hidden', { count: isolated ? r.gridHidden : r.hidden, total: r.total });
    const key = $('opt-key');
    key.replaceChildren();
    function line(name, value) {
      const row = text('div', '');
      row.className = 'opt-' + name;
      row.append(text('span', t('opt.' + name)), text('b', area(value)));
      key.append(row);
    }
    line('walls', r.web);
    line('inclined', r.open - r.angular);
    if (!isolated) line('loss', r.extra);
    $('opt-delta').textContent = t('opt.delta', { area: area(r.net - (r.centered ?? r.net)) });
    map(model.grid, r, isolated);
    if (report.open) {
      if (isolated || r.attributed) breakdown(r, isolated);
      else $('opt-values').textContent = t(failed ? 'opt.failed' : 'opt.working');
    }
    if (curve.open) {
      if (samples) graph(samples, r);
      else $('opt-plot').textContent = t(failed ? 'opt.failed' : 'opt.working');
    }
  }
  function clear() {
    clearTimeout(timer); jobs.cancel();
    result = null; failed = false;
    for (const id of ['opt-map', 'opt-ratio', 'opt-key', 'opt-hidden', 'opt-delta', 'opt-values', 'opt-plot', 'opt-net'])
      $(id).replaceChildren();
  }
  function compute(debounce = 0, keepMap = false) {
    if (!keepMap || !result) clear();
    else { clearTimeout(timer); jobs.cancel(); failed = false; }
    if (tools.hidden || !model) return;
    const settings = options();
    const cache = [settings.azimuth, settings.radial, settings.direction, settings.axial].join(',');
    if (cache !== lastCurve) samples = null;
    const chart = curve.open && !samples;
    const attribute = report.open && !isolated;
    const reuse = result && (!attribute || result.attributed);
    render();
    if (reuse && !chart) return;
    timer = setTimeout(() => {
      jobs.run({ model, options: settings, chart, chartOnly: !!reuse, report: attribute }, data => {
        if (data.failed) failed = true;
        if (data.result) result = { ...data.result, attributed: attribute };
        if (data.samples) { samples = data.samples; lastCurve = cache; }
        if (data.samples && result && curve.open) graph(samples, result);
        else render();
      });
    }, debounce);
  }
  function close() {
    if (tools.hidden) return;
    tools.hidden = true;
    tab.setAttribute('aria-pressed', 'false');
    panel.classList.remove('optical');
    clear();
    jobs.dispose();
  }
  tab.addEventListener('click', () => {
    const kind = $('preview-kind');
    if (kind.value === 'coupon') {
      kind.value = 'full';
      kind.dispatchEvent(new Event('change'));
    }
    if (!model || !tools.hidden) return;
    inspector.close();
    for (const view of panel.querySelectorAll('[data-view]')) view.setAttribute('aria-pressed', 'false');
    tab.setAttribute('aria-pressed', 'true');
    tools.hidden = false;
    panel.classList.add('optical');
    compute();
  });
  for (const key of controls) control(key).addEventListener('input', () => compute(90));
  grid.addEventListener('click', () => { isolated = true; render(); });
  assembly.addEventListener('click', () => {
    isolated = false;
    if (report.open && !result?.attributed) compute(0, true);
    else render();
  });
  $('opt-reset').addEventListener('click', () => {
    for (const key of controls) control(key).value = '0';
    isolated = false;
    compute();
  });
  for (const section of [curve, report]) section.addEventListener('toggle', () => {
    if (section.open && !tools.hidden && model) compute(0, true);
  });
  function invalidate() {
    clear(); jobs.dispose(); samples = null; model = null;
    tab.disabled = true;
    render();
  }
  function update(data, sample) {
    invalidate();
    if (sample) { close(); tab.disabled = false; return; }
    model = opticalInput(data);
    tab.disabled = false;
    const travel = model.travel;
    control('axial').min = travel?.low < 0 ? '-100' : '0';
    control('axial').disabled = !travel?.high;
    control('radial').disabled = control('direction').disabled = !travel?.radial;
    for (const key of ['axial', 'radial', 'direction']) control(key).value = '0';
    compute();
  }
  return { close, invalidate, update, translate: render };
}
