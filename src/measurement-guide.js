import { opticEnd } from './domain/resolution/mount-profile.js';
import { threaded } from './domain/options.js';
import { threadGuide } from './ui/measurements.js';
import { detailFields } from './domain/catalog.js';
import { t, formatNumber } from './i18n.js';
export { detailFields };
export { MEASUREMENT_SYMBOLS, measurementSymbols } from './field-text.js';

export { measurementPlanes } from './ui/measurements.js';

const html = (tag, cls, text) => {
  const node = document.createElement(tag);
  node.className = cls;
  if (text) node.textContent = text;
  return node;
};
const mm = value => formatNumber(value, 4) + ' mm';

// Buttons are native form controls over the SVG, so focus, touch and keyboard
// navigation use the same accessible name and target as the corresponding row.
function drawing(figure, height, measurements, title) {
  const frame = html('div', 'measure-drawing');
  figure.append(frame);
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 300 ' + height);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', [title, ...measurements.map(m => m.label)].join('. '));
  frame.append(svg);
  function add(tag, cls, attrs) {
    const node = document.createElementNS(ns, tag);
    node.setAttribute('class', cls);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    svg.append(node);
    return node;
  }
  const path = (d, cls = 'outline') => add('path', cls, { d });
  const circle = (cx, cy, r, cls = 'outline') => add('circle', cls, { cx, cy, r });
  const text = (x, y, value, anchor = 'start') => {
    add('text', 'measure-label', { x, y, 'text-anchor': anchor }).textContent = value;
  };
  function mark(key, x, y) {
    const m = measurements.find(item => item.field === key);
    const button = html('button', 'measure-key', m.symbol);
    button.type = 'button';
    button.dataset.measurement = key;
    button.style.left = x / 3 + '%';
    button.style.top = y / height * 100 + '%';
    button.title = m.label;
    button.setAttribute('aria-label', t('guide.edit', { label: m.label }));
    button.setAttribute('aria-controls', key);
    frame.append(button);
  }
  function across(x1, x2, y, from, key, buttonY = y) {
    path(`M${x1} ${from}V${y}M${x2} ${from}V${y}`, 'extension');
    path(`M${x1} ${y - 5}v10m0 -5H${x2}m0 -5v10`, 'dimension');
    mark(key, (x1 + x2) / 2, buttonY);
  }
  function along(x, y1, y2, from, key, buttonX) {
    const [start, end] = Array.isArray(from) ? from : [from, from];
    path(`M${start} ${y1}H${x}M${end} ${y2}H${x}`, 'extension');
    path(`M${x - 5} ${y1}h10m-5 0V${y2}m-5 0h10`, 'dimension');
    mark(key, buttonX, (y1 + y2) / 2);
  }
  return { path, circle, text, mark, across, along };
}

// Keep the input below the diagram in place while the user clears a measurement.
function unavailable(figure, height, key = 'guide.invalid') {
  const warning = html('p', 'measure-warning', t(key));
  warning.style.aspectRatio = '300 / ' + height;
  figure.append(warning);
}

const isFace = m => m.field === 'visorRimOuter' || m.field === 'visorRimOpening';

function drawProfile(figure, p, data, planes) {
  const { inside, rear, front, stop, face } = planes;
  const title = t(threaded(p) ? inside ? 'guide.minor' : 'guide.major' : inside ? 'guide.bore' : 'guide.body');
  figure.append(html('strong', 'measure-title', title));
  if (!planes.valid) return unavailable(figure, 204);
  const fields = data.measurements.filter(m => !isFace(m));
  if (data.onRim) {
    const d = drawing(figure, 136, fields, title);
    d.circle(150, 68, 61, 'material');
    d.circle(150, 68, 46, 'bore');
    d.across(104, 196, 68, 68, 'diameter');
    return;
  }
  const d = drawing(figure, 204, fields, title);
  const top = 52, end = 152;
  const radius = diameter => 65 * (diameter / Math.max(rear.diameter, front.diameter));
  const r1 = radius(rear.diameter), r2 = radius(front.diameter);
  const contactY = stop ? top + (end - top) * (stop.span / p.mountLength) : end;
  const contactR = stop ? radius(stop.diameter) : r2;
  const offset = inside ? 14 : -14;
  d.path('M150 40V164', 'axis');
  for (const sign of [-1, 1]) {
    const x = r => 150 + sign * r;
    const wall = r => x(Math.max(0, r + offset));
    d.path(`M${x(r1)} ${top}L${x(contactR)} ${contactY}H${wall(contactR)}L${wall(r1)} ${top}Z`, 'material');
    d.path(`M${x(r1)} ${top}L${x(contactR)} ${contactY}`, 'surface');
    if (stop) {
      d.path(`M${x(contactR)} ${contactY}L${x(r2)} ${end}`, 'extension nominal');
      d.path(`M${wall(contactR)} ${contactY}H${x(contactR)}`, 'bearing');
    }
    if (face?.valid) {
      const y = inside ? top : end;
      d.path(`M${x(radius(face.inner))} ${y}H${x(radius(face.outer))}`, 'bearing');
    }
  }
  if (p.shape === 'cone' || !inside || stop)
    d.across(150 - r1, 150 + r1, 34, top, rear.key, 16);
  if (p.shape === 'cone' || (inside && !stop))
    d.across(150 - r2, 150 + r2, 170, end, front.key, 188);
  d.along(252, top, end, [150 + r1, 150 + r2], 'mountLength', 278);
  if (stop) {
    d.path(`M65 ${contactY}H235`, 'datum');
    d.along(48, contactY, end, [150 - contactR, 150 - r2], 'stopPosition', 22);
    d.text(150, contactY < 65 ? contactY + 16 : contactY - 6, t('guide.stop'), 'middle');
    figure.append(html('p', 'measure-result', t(threaded(p) ? 'guide.atThreadStop' : 'guide.atStop',
      { diameter: formatNumber(stop.diameter, 3), length: formatNumber(stop.span, 3) })));
  }
  d.text(3, 21, t(inside ? face ? 'guide.step' : 'guide.tip' : 'guide.back'));
  d.text(3, 193, t(stop ? 'guide.grid' : inside ? 'guide.mouth'
    : p.construction === 'retainer' ? 'guide.seat' : 'guide.frontEnd'));
}

function drawFace(figure, p, data, planes) {
  const { face, inside } = planes;
  const title = t(inside ? 'guide.faceIn' : 'guide.faceOut');
  figure.append(html('strong', 'measure-title measure-divider', title));
  if (!face.valid) return unavailable(figure, 148, 'guide.invalidFace');
  const fields = data.measurements.filter(m => isFace(m));
  const d = drawing(figure, 148, fields, title);
  const radius = diameter => 61 * (diameter / opticEnd(p));
  const outer = radius(face.outer), inner = radius(face.inner);
  d.circle(78, 74, 61, 'outline');
  if (face.limit < opticEnd(p)) d.circle(78, 74, radius(face.limit), 'nominal');
  d.circle(78, 74, outer, 'face');
  d.circle(78, 74, inner, 'bore');
  if (!face.automatic) d.across(78 - outer, 78 + outer, 49, 74, 'visorRimOuter');
  d.across(78 - inner, 78 + inner, face.automatic ? 74 : 99, 74, 'visorRimOpening');
  const source = threaded(p) && !inside ? t('guide.sourceMinor') : data.measurements.find(m => m.field === planes.last.key).symbol;
  d.text(160, 30, face.automatic ? t('guide.faceAuto', { source }) : fields.find(m => m.field === 'visorRimOuter').symbol + ' · ' + t('guide.outer'));
  d.text(160, 51, mm(face.outer));
  d.text(160, 98, fields.find(m => m.field === 'visorRimOpening').symbol + ' · ' + t('guide.inner'));
  d.text(160, 119, mm(face.inner));
  const note = t(face.automatic ? 'guide.faceFlat' : 'guide.faceMeasured');
  figure.append(html('p', 'measure-note', note + (threaded(p) && !inside ? ' ' + t('guide.faceThread') : '')));
}

// Elevation represents radius, not diameter. Equal XY scale preserves the flank angle.
function drawThread(figure, p, fields) {
  const guide = threadGuide(p);
  if (!guide) return unavailable(figure, 178);
  const d = drawing(figure, 178, fields, t('guide.thread'));
  const { female, step, flat, run, bottom, top, left, right, level, crest, width } = guide;
  let profile = `M${left} ${level}`;
  for (const center of [154 - step / 2, 154 + step / 2]) {
    const x = center - width / 2;
    profile += `H${x - run}L${x} ${crest}h${width}l${run} ${level - crest}`;
  }
  d.path(profile + 'H' + right, 'surface');
  const start = left + step / 2;
  d.across(start, start + step, 35, crest, 'threadPitch', 16);
  const center = female ? 154 : start + step;
  d.across(center - flat / 2, center + flat / 2, 140, top, 'threadFlat', 160);
  const crestEnd = start + step + width / 2;
  d.along(252, top, bottom, female ? [right, crestEnd] : [crestEnd, right], 'threadDepth', 278);
  // Mark the included angle with a pair of lines parallel to the two flanks.
  const a = p.threadAngle * Math.PI / 360, x = Math.sin(a), y = Math.cos(a);
  d.path(`M${75 - 30*x} ${163 - 30*y}L75 163L${75 + 30*x} ${163 - 30*y}`, 'outline');
  d.path(`M${75 - 18*x} ${163 - 18*y}A18 18 0 0 1 ${75 + 18*x} ${163 - 18*y}`, 'dimension');
  d.mark('threadAngle', 23, 148);
  d.text(4, Math.min(93, top + 4), t('guide.crestValue'));
  d.text(4, bottom + 4, t('guide.rootValue'));
  figure.append(html('p', 'measure-note', t(p.mode === 'insert' ? 'guide.threadFemale' : 'guide.threadMale')));
}

function drawRings(figure, p, fields) {
  const d = drawing(figure, 120, fields, t('guide.ring'));
  const second = fields.length === 3;
  for (const [i, field] of fields.slice(0, -1).entries()) {
    const x = second ? 50 + 103 * i : 91, radius = second ? 45 : 52;
    d.circle(x, 60, radius, 'material');
    d.circle(x, 60, radius - 12, 'bore');
    d.across(x - radius + 12, x + radius - 12, 60, 60, field.field);
  }
  d.circle(251, 79, 27, 'material');
  d.across(224, 278, 36, 79, 'oRingSection', 17);
  figure.append(html('p', 'measure-note', t('guide.ringHelp')));
}

function drawClamp(figure, p, fields) {
  const d = drawing(figure, 104, fields, t('guide.clamp'));
  d.path('M48 4V100M195 4V100', 'nominal');
  d.path('M48 26H195V78H48Z', 'material');
  d.path('M48 26H195M48 78H195', 'surface');
  d.along(232, 26, 78, 195, 'clampWidth', 259);
  figure.append(html('p', 'measure-note', t('guide.clampHelp')));
}

function drawLens(figure, p, fields, planes) {
  const { lens } = planes;
  const zero = lens.z === lens.datum, reversed = lens.z !== null && lens.z > lens.datum;
  const d = drawing(figure, 112, fields, t('guide.lens'));
  const reference = p.stop !== 'none' ? 'guide.stop' : p.construction === 'integral' ? 'guide.gridBack'
    : p.mode === 'insert' ? p.construction === 'visor' ? 'guide.step' : 'guide.mouth'
    : p.construction === 'visor' ? 'guide.frontFace' : 'guide.seatBack';
  const base = reversed ? 29 : 98, plane = reversed ? 98 : 29;
  d.text(8, base - 8, t(reference));
  d.path(`M8 ${base}H220`, 'bearing');
  if (zero) d.mark('lensRecess', 264, 65);
  else {
    d.path(`M8 ${plane}H220`, 'nominal');
    d.text(8, plane - 8, t(lens.z === null ? 'controls.lensUnknown' : 'guide.lensPlane'));
    d.along(234, plane, base, 220, 'lensRecess', 264);
  }
  const note = zero ? 'guide.lensZero' : p.calculation === 'legacy' ? 'guide.lensLegacy' : 'guide.lensHelp';
  figure.append(html('p', 'measure-note', t(note)));
}

const details = {
  'group.reference': ['guide.lens', drawLens],
  'group.thread': ['guide.thread', drawThread],
  'group.retention': ['guide.ring', drawRings],
  'group.slots': ['guide.clamp', drawClamp],
};

export function createMeasurementGuides(form, open) {
  for (const key of ['group.diameter', ...Object.keys(details)]) {
    const group = form.querySelector('[data-control-group="' + key + '"]');
    const main = key === 'group.diameter';
    const panel = html('details', 'measure-help');
    panel.dataset.measureGroup = key;
    panel.open = main && open;
    const figure = html('figure', 'measurement-guide');
    panel.append(document.createElement('summary'), figure);
    if (main) {
      figure.id = 'measurement-guide';
      group.querySelector('legend').after(panel);
    } else group.querySelector('fieldset').prepend(panel);
  }
}

export function updateMeasurementGuides(form, p, { data, planes, details: active }) {
  for (const panel of form.querySelectorAll('[data-measure-group]')) {
    const key = panel.dataset.measureGroup, main = key === 'group.diameter';
    panel.hidden = !main && !active[key];
    const figure = panel.querySelector('figure');
    figure.replaceChildren();
    if (panel.hidden) continue;
    panel.querySelector('summary').textContent = t(main ? 'controls.measure' : details[key][0]);
    if (main) {
      drawProfile(figure, p, data, planes);
      figure.append(html('p', 'measure-note', [data.caption, data.orientation, threaded(p) && t('guide.crests')].filter(Boolean).join(' ')));
      if (planes.face) drawFace(figure, p, data, planes);
    } else {
      details[key][1](figure, p, active[key], planes);
    }
    figure.append(html('figcaption', '', t('guide.instruction')));
  }
}
