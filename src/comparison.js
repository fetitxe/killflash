import './comparison.css';
import { t } from './i18n.js';
import { workerSlot } from './worker-slot.js';
import { generateSaved } from './library-import.js';
import { describeDesign } from './ui/comparison.js';
import { label, table, node } from './comparison-table.js';
import { geometryView } from './comparison-geometry.js';
import { opticalView } from './comparison-optics.js';

function panel() {
  const dialog = document.createElement('dialog');
  dialog.id = 'design-comparison';
  dialog.setAttribute('aria-labelledby', 'cmp-title');
  const source = id => `<div class="cmp-source">
    <label class="cmp-${id.toLowerCase()}" for="cmp-${id}">${id}</label>
    <select id="cmp-${id}"></select>
    <button id="cmp-edit-${id}">${label('edit')} ${id}</button>
  </div>`;
  dialog.innerHTML = `<div class="cmp-head">
    <div class="cmp-line">
      <h2 id="cmp-title">${label('title')}</h2>
      <button id="cmp-close">${t('library.title')}</button>
      <button id="cmp-back">${label('back')}</button>
    </div>
    <div class="cmp-sources">
      ${source('A')}
      <button id="cmp-swap" title="${label('swap')}" aria-label="${label('swap')}">⇄</button>
      ${source('B')}
    </div>
    <div class="cmp-line cmp-tabs">
      <button data-tab="geometry">${label('geometry')}</button>
      <button data-tab="dimensions">${label('dimensions')}</button>
      <button data-tab="optics">${t('opt.tab')}</button>
    </div>
  </div>
  <div id="cmp-status" role="status"></div>
  <div id="cmp-content"></div>`;
  dialog.onkeydown = event => event.stopPropagation();
  document.body.append(dialog);
  return dialog;
}

export function compareDesigns({ records, session, spawn, back, edit, closed }) {
  const dialog = panel();
  const get = id => dialog.querySelector('#cmp-' + id);
  const selects = [get('A'), get('B')], buttons = [get('edit-A'), get('edit-B')];
  const status = get('status'), content = get('content');
  const tabs = [...dialog.querySelectorAll('[data-tab]')];
  const revision = session.revision, current = session.model(revision);
  const sources = [...records].sort((a, b) => b.updatedAt - a.updatedAt);
  if (current) sources.unshift({ name: label('current') });
  const state = { angle: 0, azimuth: 0, isolated: false, only: false,
    mode: matchMedia('(max-width: 650px)').matches ? 'single' : 'split', side: 0,
    view: '3d', zoom: 1, edges: false, mounting: false, hidden: [new Set(), new Set()] };
  let tab = 'geometry', cache = new Map(), task, view, models, metrics;
  function clearView() {
    view?.dispose();
    view = undefined;
    content.replaceChildren();
  }
  function close() {
    if (!dialog.isConnected) return;
    task?.abort();
    clearView();
    cache.clear();
    dialog.close();
    dialog.remove();
    closed();
  }
  function display() {
    clearView();
    dialog.scrollTop = 0;
    for (const button of tabs) button.setAttribute('aria-pressed', String(button.dataset.tab === tab));
    if (!models) return;
    if (tab === 'geometry') {
      view = geometryView(content, models, state);
      const keys = ['diameter', 'total', 'cells', 'volume'];
      content.append(table(metrics.map(list => keys.map(id => list.find(m => m.id === id))), { summary: true }));
    } else if (tab === 'optics') {
      view = opticalView(content, models, state);
    } else {
      const toggle = node('label', '', 'cmp-check'), box = document.createElement('input');
      box.type = 'checkbox';
      box.id = 'cmp-only';
      box.checked = state.only;
      toggle.append(box, label('only'));
      const values = node('div', '');
      const render = () => values.replaceChildren(table(metrics, { grouped: true, only: state.only }));
      box.onchange = () => { state.only = box.checked; render(); };
      content.append(toggle, node('p', label('diff')), values);
      render();
    }
  }
  const selected = i => sources[selects[i].selectedIndex];
  async function load(swap = false) {
    task?.abort();
    const { signal } = task = new AbortController();
    const pair = [selected(0), selected(1)];
    models = metrics = undefined;
    for (const b of buttons) b.disabled = true;
    display();
    if (swap) state.hidden.reverse();
    else state.hidden = [new Set(), new Set()];
    status.textContent = label('loading');
    const slot = workerSlot(spawn, { kind: 'generate' });
    try {
      const next = new Map();
      for (const d of new Set(pair)) {
        const model = cache.get(d) ?? (d.config ? await generateSaved(slot, d, signal) : current);
        signal.throwIfAborted();
        next.set(d, model);
      }
      cache = next;
      models = pair.map(d => cache.get(d));
      metrics = models.map(m => describeDesign(m, t));
      status.textContent = pair[0] === pair[1] ? label('same') : '';
      display();
      for (const b of buttons) b.disabled = false;
    } catch (error) {
      if (signal.aborted) return;
      clearView();
      models = metrics = undefined;
      cache.clear();
      status.textContent = label('failed');
    } finally { slot.dispose(); }
  }
  selects.forEach((s, i) => {
    const saved = document.createElement('optgroup');
    saved.label = t('library.title');
    sources.forEach((d, index) => {
      const option = new Option(d.name, String(index));
      if (d.config) saved.append(option);
      else s.add(option);
    });
    s.append(saved);
    s.selectedIndex = Math.min(i, sources.length - 1);
    s.onchange = () => load();
    buttons[i].onclick = () => {
      const design = selected(i);
      close();
      if (design.config) edit(design);
      else back();
    };
  });
  get('swap').onclick = () => {
    const [a, b] = selects;
    [a.selectedIndex, b.selectedIndex] = [b.selectedIndex, a.selectedIndex];
    load(true);
  };
  tabs.forEach(b => b.onclick = () => {
    if (tab !== b.dataset.tab) { tab = b.dataset.tab; display(); }
  });
  get('close').onclick = close;
  get('back').onclick = back;
  dialog.oncancel = event => { event.preventDefault(); close(); };
  dialog.showModal();
  load();
  return { close, refresh() {
    if (revision !== session.revision || current !== session.model(revision)) close();
  } };
}
