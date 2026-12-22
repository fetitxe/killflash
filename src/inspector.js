import { sectionDimensions } from './section-dimensions.js';
import { drawSection, polygonPath, svgElement } from './fallback.js';
import { t, formatNumber } from './i18n.js';
import { fullLengthCoupon } from './designs.js';
import { metricSelection } from './thread.js';
import { assemblyItems, displacement } from './assembly-view.js';

const $ = id => document.getElementById(id);

export function createInspector(form, focus, onOpen) {
  const panel = $('preview'), tab = $('inspect'), tools = $('section-tools');
  const choice = $('dimension-choice'), edit = $('dimension-edit'), zoom = $('dimension-zoom');
  const plot = $('longitudinal'), badge = $('dimension-value');
  const mode = $('assembly-mode'), inspection = $('fit-inspection');
  const lateral = $('motion-x'), axial = $('motion-z');
  let nominal = [], auditing = false, previous;
  const offset = () => displacement(model.audit.travel, lateral.valueAsNumber, axial.valueAsNumber);
  const relations = () => assemblyItems(model, nominal, model.audit.travel ? offset() : undefined);
  const views = [...panel.querySelectorAll('[data-view]')];
  let model, planes, items = [], selected = 'total', expanded = false, coupon = false;
  let follow = true, returning = false, desired, svg, geometry, overlay;
  const control = key => form.elements.namedItem(key);
  const label = key => control(key).closest('[data-field]').querySelector('[data-control-label]').textContent;
  const title = item => item.title ? t('inspect.' + item.title) : label(item.field);
  const active = () => items.find(item => item.id === selected);
  const canEdit = item => item?.field && !control(item.field)?.disabled && !control(item.field)?.closest('[hidden]');

  function resetMotion() {
    lateral.value = axial.value = '0';
    geometry?.querySelector('[data-piece="cartridge"]')?.removeAttribute('transform');
  }
  function setAudit(enabled) {
    if (enabled === auditing) return;
    auditing = enabled;
    mode.setAttribute('aria-pressed', String(enabled));
    inspection.hidden = !enabled;
    resetMotion();
    desired = null;
    expanded = false;
    if (enabled) {
      previous = selected;
      selected = relations()[0].id;
    } else {
      items = nominal;
      selected = previous;
    }
    translate();
  }
  mode.addEventListener('click', () => setAudit(!auditing));
  function move(event) {
    if (!auditing || !model?.audit.travel) return;
    if (event.target === lateral) selected = 'play';
    else if (event.target === axial) selected = offset().z >= model.audit.travel.high / 2 ? 'frontPlay' : 'rearPlay';
    else resetMotion();
    items = relations();
    render();
  }
  lateral.addEventListener('input', move);
  axial.addEventListener('input', move);
  $('motion-reset').addEventListener('click', move);

  function selectView(open) {
    if (open) onOpen();
    tools.hidden = !open;
    panel.classList.toggle('inspecting', open);
    panel.classList.toggle('showing-conflict', open && !$('comparison').hidden);
    tab.setAttribute('aria-pressed', String(open));
    if (open) {
      for (const v of views) v.setAttribute('aria-pressed', 'false');
      render();
    }
  }
  tab.addEventListener('click', () => {
    follow = true;
    const target = desired && forKey(desired);
    if (target && target.id !== selected) { selected = target.id; expanded = false; }
    selectView(true);
  });
  function goToField() {
    const item = active();
    if (!model || !canEdit(item)) return;
    returning = true;
    panel.classList.remove('enlarged');
    focus(control(item.field));
    returning = false;
  }
  edit.addEventListener('click', goToField);
  badge.addEventListener('click', goToField);
  plot.addEventListener('click', event => {
    if (overlay?.contains(event.target)) goToField();
  });
  zoom.addEventListener('click', () => { expanded = !expanded; render(); });
  choice.addEventListener('change', () => {
    selected = choice.value; expanded = false;
    if (auditing && !active().moving) { resetMotion(); items = relations(); }
    desired = null;
    render();
  });
  const preferred = { clearance: 'fitGap', cartridgeClearance: 'play' };
  const forKey = key => items.find(i => i.id === (preferred[key] ?? key)) || items.find(i => i.field === key);
  form.addEventListener('focusin', e => {
    const key = e.target.id === 'metric-pitch' ? 'threadPitch' : e.target.name;
    if (returning || coupon || !key) return;
    setAudit(false);
    desired = key;
    const target = forKey(key);
    if (!target || !follow || !model) return;
    if (target.id !== selected) expanded = false;
    selected = target.id;
    selectView(true);
  });

  // Mobile keeps the same viewer in place. The large view is optional and
  // entering the editor returns to the small, pinned view.
  const nav = document.querySelector('.workspace-nav');
  nav.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link) return;
    const large = link.hash === '#preview';
    panel.classList.toggle('enlarged', large);
    if (link.hash === '#settings' || large) {
      event.preventDefault();
      if (large || panel.getBoundingClientRect().top > nav.offsetHeight + 8 ||
          $('settings').getBoundingClientRect().bottom < window.innerHeight / 3)
        document.querySelector('.workspace').scrollIntoView({ block: 'start' });
      if (large) panel.focus({ preventScroll: true });
    }
  });
  form.addEventListener('focusin', event => {
    panel.classList.remove('enlarged');
    if (returning || !event.target.matches('input[type=number],select')) return;
    const settings = $('settings').getBoundingClientRect();
    if (window.matchMedia('(min-width: 721px)').matches) {
      if (settings.top < 0 || settings.top + panel.offsetHeight > window.innerHeight)
        document.querySelector('.workspace').scrollIntoView({ block: 'start' });
    } else if (event.target.getBoundingClientRect().top < panel.getBoundingClientRect().bottom) {
      event.target.closest('[data-field],.metric-preset')?.scrollIntoView({ block: 'center' });
    }
  });
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--preview-height', panel.offsetHeight + 'px');
    const input = document.activeElement;
    if (!panel.classList.contains('showing-conflict') || !form.contains(input) ||
        input.type !== 'number' || !window.matchMedia('(max-width: 720px)').matches) return;
    const top = input.getBoundingClientRect().top;
    const bottom = panel.getBoundingClientRect().bottom + 12;
    if (top >= 0 && top < bottom) window.scrollBy({ top: top - bottom, behavior: 'instant' });
  }).observe(panel);
  new ResizeObserver(() => { if (!tools.hidden && model) position(); }).observe(plot);

  function update(data, sample) {
    setAudit(false);
    model = data;
    coupon = sample;
    mode.hidden = sample;
    if (sample) {
      const from = Math.min(...data.pieces.map(c => c.bounds.min[2]));
      const to = Math.max(...data.pieces.map(c => c.bounds.max[2]));
      const field = fullLengthCoupon(data.parameters) ? null : 'couponLength';
      items = [{ id: 'coupon', title: 'coupon', field, axis: 'z', from, to, at: data.stats.diameter / 2, value: to - from }];
      planes = null;
    } else {
      ({ planes, items } = sectionDimensions(data));
    }
    nominal = items;
    const travel = model.audit.travel;
    if (travel) {
      axial.min = travel.low < 0 ? '-100' : '0';
      axial.disabled = !travel.high;
      lateral.disabled = !travel.radial;
    }
    const target = desired && forKey(desired);
    const next = target || active() || items[0];
    if (next.id !== selected) expanded = false;
    selected = next.id;
    desired = null;
    choice.disabled = zoom.disabled = false;
    svg = null;
    if (follow && target && tools.hidden) selectView(true);
    translate();
  }
  function translate() {
    if (!model) return;
    if (auditing) items = relations();
    choice.replaceChildren(...items.map(i => new Option(title(i), i.id)));
    choice.value = selected;
    if (!tools.hidden) render();
  }
  function invalidate() {
    model = null;
    setAudit(false);
    mode.hidden = true;
    $('fit-readout').textContent = '';
    panel.classList.remove('showing-conflict');
    $('comparison').hidden = true;
    $('comparison').replaceChildren();
    choice.disabled = edit.disabled = zoom.disabled = true;
    badge.hidden = true;
    $('dimension-name').textContent = '—';
    svg?.removeAttribute('aria-label');
    overlay?.replaceChildren();
    $('dimension-kind').textContent = t('state.pending');
    edit.hidden = true;
  }
  function buildGeometry(view) {
    const plan = view === 'plan' || view === 'slot';
    if (plan) {
      svg = svgElement('svg', { role: 'img' });
      const grid = model.components.find(c => c.id === 'cartridge') ?? model.components[0];
      const cut = view === 'slot' ? model.components[0].slotCut : grid.plan;
      const rotation = view === 'slot' ? 0 : model.parameters.rotation % 360;
      svg.append(svgElement('path', { d: polygonPath(cut), 'fill-rule': 'evenodd', transform: 'rotate(' + rotation + ')' }));
      plot.replaceChildren(svg);
    } else {
      svg = drawSection(plot, model, view === 'sector');
    }
    svg.dataset.cut = view;
    svg.dataset.plan = String(plan);
    geometry = svgElement('g');
    geometry.append(...svg.children);
    overlay = svgElement('g');
    svg.append(geometry, overlay);
    if (plan || !planes) return;
    const { rear, front, stop } = planes;
    // The dashed line is the nominal optic envelope, never part of a solid.
    for (const sign of [-1, 1]) {
      const path = (a, b, cls) => geometry.append(svgElement('line', {
        x1: sign * a.diameter / 2, y1: a.z, x2: sign * b.diameter / 2, y2: b.z,
        class: cls, 'vector-effect': 'non-scaling-stroke',
      }));
      path(rear.z === front.z ? { ...rear, z: model.parameters.height } : rear, stop ?? front, 'optic-edge');
      if (stop) path(stop, front, 'optic-projected');
    }
  }
  function render() {
    const item = active();
    if (!model || !item || tools.hidden) return;
    const sector = model.parameters.mode === 'slotted' &&
      ['skirt', 'chamfer', 'clampRecess', 'clampPosition', 'clampWidth', 'bandSpace', 'fitGap'].includes(item.id);
    const view = ['plan', 'slot'].includes(item.axis) ? item.axis : sector ? 'sector' : 'section';
    if (!svg || svg.dataset.cut !== view) buildGeometry(view);
    if (auditing) {
      $('fit-readout').textContent = item.detail;
      $('cart-motion').hidden = !item.moving;
      if (model.audit.travel) {
        const { x, z } = offset();
        const dz = item.lensLimit ? model.audit.travel.low : z;
        geometry.querySelector('[data-piece="cartridge"]').setAttribute('transform', 'translate(' + x + ' ' + dz + ')');
        for (const [slider, n] of [[lateral, x], [axial, z]]) {
          const text = formatNumber(n || 0, 6) + ' mm';
          slider.nextElementSibling.value = text;
          slider.setAttribute('aria-valuetext', text);
        }
      }
    }
    choice.value = selected;
    $('dimension-name').textContent = title(item);
    const field = canEdit(item) && item.field;
    overlay.classList.toggle('editable', Boolean(field));
    const kind = auditing ? t('audit.mode') : t('inspect.' + view) + ' · ' +
      t(item.title ? 'inspect.derived' : 'inspect.entered');
    $('dimension-kind').textContent = kind;
    edit.hidden = !field; edit.disabled = !field;
    badge.hidden = false; badge.disabled = !field;
    const digits = item.id === 'threadDepth' && metricSelection(model.parameters) ? 5 : 6;
    badge.textContent = formatNumber(item.value, digits) + ' mm';
    const description = title(item) + ' · ' + badge.textContent;
    svg.setAttribute('aria-label', description + ' · ' + kind);
    if (field) {
      const action = t('guide.edit', { label: label(field) });
      edit.textContent = action;
      edit.title = action;
      badge.setAttribute('aria-label', action + ' · ' + badge.textContent);
      badge.setAttribute('aria-controls', field);
    } else {
      badge.setAttribute('aria-label', description);
      badge.removeAttribute('aria-controls');
    }
    zoom.setAttribute('aria-pressed', String(expanded));
    zoom.textContent = t(expanded ? 'inspect.whole' : 'inspect.zoom');
    position();
  }

  // Draw extension lines in screen pixels so ticks and labels stay legible
  // independently of the model scale, zoom and available viewport.
  function position() {
    const i = active(), w = plot.clientWidth, h = plot.clientHeight;
    if (!model || !i || !svg || !w || !h) return;
    const horizontal = i.axis === 'x', plan = i.axis === 'plan' || i.axis === 'slot';
    const { stats: s, parameters: p } = model;
    const half = Math.max(s.diameter, p.diameter, p.shape === 'cone' ? p.diameterEnd : 0) / 2;
    const low = plan ? -half : Math.min(s.minZ, p.lensKnown ? -p.lensDistance : s.minZ);
    const high = plan ? half : Math.max(s.maxZ, p.lensKnown ? -p.lensDistance : s.maxZ);
    const mid = (i.from + i.to) / 2;
    let cx = 0, cy = (low + high) / 2;
    const pad = Math.min(42, h * 0.21), full = Math.min((w - 2 * pad) / (half * 2), (h - 2 * pad) / (high - low));
    let scale = full;
    if (expanded || plan) {
      cx = horizontal ? mid : i.at; cy = horizontal ? i.at : mid;
      const span = Math.max(Math.abs(i.to - i.from), .02);
      scale = Math.max(full, Math.min(full * 1000, (horizontal ? w : h) / (span * (expanded ? 1.8 : 4))));
    }
    const dx = w / 2 - cx * scale, dy = h / 2 - cy * scale;
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    geometry.setAttribute('transform', 'translate(' + dx + ' ' + dy + ') scale(' + scale + ')');
    overlay.replaceChildren();
    const line = (x1, y1, x2, y2, cls) => overlay.append(svgElement('line', { x1, y1, x2, y2, class: cls }));
    const point = v => (horizontal ? dx : dy) + v * scale;
    const base = (horizontal ? dy : dx) + i.at * scale;
    const start = point(i.from), finish = point(i.to);
    const side = i.at < 0 ? -1 : 1;
    const dim = horizontal ? side < 0 ? 17 : h - 17 : side < 0 ? 18 : w - 18;
    const segment = (x1, y1, x2, y2, cls) => horizontal
      ? line(x1, y1, x2, y2, cls) : line(y1, x1, y2, x2, cls);
    for (const v of [start, finish]) {
      segment(v, base, v, dim, 'extension-line');
      segment(v, dim - 5, v, dim + 5, 'dimension-line');
    }
    segment(start, dim, finish, dim, 'dimension-line');
    segment(start, base, finish, base, 'selected-span');
    segment(start, base, finish, base, 'dimension-hit');
    segment(start, dim, finish, dim, 'dimension-hit');
    const clamp = (v, size, max) => Math.max(size / 2 + 5, Math.min(max - size / 2 - 5, v));
    let anchor = point(mid);
    if (horizontal && Math.abs(start - finish) < badge.offsetWidth + 18) {
      const direction = anchor > w / 2 ? -1 : 1;
      const edge = direction > 0 ? Math.max(start, finish) : Math.min(start, finish);
      anchor = edge + direction * (badge.offsetWidth / 2 + 10);
      line(edge, dim, anchor, dim, 'extension-line');
    }
    const bx = clamp(horizontal ? anchor : dim - side * (badge.offsetWidth / 2 + 9), badge.offsetWidth, w);
    const by = clamp(horizontal ? dim : point(mid), badge.offsetHeight, h);
    badge.style.left = bx + 'px'; badge.style.top = by + 'px';
  }
  function compare() {
    $('comparison').hidden = false;
    $('model-state').parentElement.dataset.conflictTitle = t('diag.error');
    if (follow || !tools.hidden || panel.classList.contains('optical')) selectView(true);
  }
  function select(id) {
    setAudit(false);
    if (!model || !items.some(i => i.id === id)) return;
    follow = true; desired = null; selected = id; expanded = false;
    panel.classList.remove('enlarged');
    selectView(true);
    document.querySelector('.workspace').scrollIntoView({ block: 'start' });
    choice.focus({ preventScroll: true });
  }
  return { update, translate, invalidate, compare, select, close() { follow = false; selectView(false); setAudit(false); } };
}
