import './palette.css';
import './styles.css';
import './brand.css';
import './form.css';
import './inspector.css';
import './assistance.css';
import './optical.css';
import './workspace.css';
import { createOpticalView } from './optical-view.js';
import { workerSlot } from './worker-slot.js';
import { createAssistance } from './assistance-ui.js';
import { describeConflict } from './diagnostics.js';
import { assess, planCorrections } from './prediction.js';
import { createInspector } from './inspector.js';
import { toEditorConfig } from './config.js';
import { createDrafts, matrixDefaults } from './matrix.js';
import { FIELDS, renderControls, readControls, updateControls, translateControls, switchRingSizing } from './controls.js';
import { exportFile, saveFile } from './exports.js';
import { createCorrectionQueue } from './corrections.js';
import { createFallback } from './fallback.js';
import { createValidationFeedback } from './validation-ui.js';
import { t, getLanguage, setLanguage, readLanguage, translatePage, formatNumber } from './i18n.js';
import { localizeModel, summaryLines, formatRingID } from './model-text.js';
import { ModelError } from './validation.js';
import { createAnalytics } from './analytics.js';
import { configureContact, CONTACT_FORM_ID } from './contact.js';

const $ = id => document.getElementById(id);
configureContact($('contact'), import.meta.env.VITE_TALLY_FORM_ID ?? CONTACT_FORM_ID);
let languageStorage;
try { languageStorage = window.localStorage; } catch { /* The selector also works without storage. */ }
setLanguage(readLanguage(languageStorage)); translatePage(); $('language').value = getLanguage();
const analytics = createAnalytics({ production: import.meta.env.PROD, language: getLanguage });
const form = $('parameters'), loading = $('loading'), status = $('status'), state = $('model-state');
const exportButtons = [...document.querySelectorAll('[data-export]')];
const drafts = createDrafts();
const feedback = createValidationFeedback(form, $('model-feedback'), status, $('error-fields'));
let current = matrixDefaults(), viewer, lastModel, displayedModel, requestID = 0, debounce;
let visibleModel, lastEditedField, currentError, currentNotice;
let stateKey = 'state.preparing', statusText = { key: 'status.initializing' };
const fmt = formatNumber;
const inspector = createInspector(form, feedback.focus, () => optics.close());
const optics = createOpticalView(inspector);
const spawnGenerator = () => new Worker(new URL('./generator.worker.js', import.meta.url), { type: 'module' });
const generation = workerSlot(spawnGenerator);
const corrections = createCorrectionQueue(spawnGenerator);
const assistance = createAssistance(form, inspector, feedback.focus, applyCorrection);
const assessDraft = () => assess(readControls(form));
let lastValid, undo, editing, applying = false;
const undoButton = document.createElement('button');
undoButton.type = 'button';
undoButton.className = 'undo-change';
function setUndo(change) {
  undo = change;
  undoButton.remove();
  if (!change) return;
  const input = form.elements[change.field];
  undoButton.textContent = t('predict.undo');
  undoButton.setAttribute('aria-controls', input.id);
  input.closest('[data-field]').append(undoButton);
}
function writeEdit(field, value, restore) {
  const input = form.elements[field];
  if (input.disabled || input.type !== 'number') return;
  $('preview').classList.remove('enlarged');
  applying = true;
  try {
    input.value = Number.isFinite(value) ? String(value) : '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    setUndo(restore);
    feedback.focus(input);
  } finally { applying = false; editing = undefined; }
}
function applyCorrection(error, field, value) {
  if (currentError !== error || !error.verified?.some(c => c.field === field && c.value === value)) return;
  writeEdit(field, value, { field, value: current[field] });
}
undoButton.addEventListener('click', () => {
  if (undo) writeEdit(undo.field, undo.value);
});
form.addEventListener('focusout', event => { if (editing === event.target) editing = undefined; });

function setState(key) { stateKey = key; state.textContent = t(key); }
function message(key, params) { currentError = null; statusText = { key, params }; feedback.clear(); status.textContent = t(key, params); }
function showError(error, focus = false) {
  currentError = error;
  const p = readControls(form), aliases = { mode: ['position'], design: ['construction'], lensDistance: ['lensRecess'],
    visorRimOuter: p.frontFace === 'flush' ? [p.shape === 'cone' ? 'diameterEnd' : 'diameter', 'frontFace'] : ['visorRimOuter'],
    chamfer: p.chamferMode === 'auto' ? ['chamferMode', 'skirt', 'mountLength'] : ['chamfer'],
    cartDiameter: p.cartSizing === 'auto' ? ['cartSizing', 'cartridgeClearance', 'diameter'] : ['cartDiameter'],
    opticalDiameter: p.openingMode === 'auto' ? ['openingMode', p.construction === 'integral' ? 'rim' : 'cartridgeRim'] : ['opticalDiameter'],
    slotLength: p.slotSizing === 'auto' ? ['mountLength', 'bridge', 'slotWidth', 'slotSizing'] : ['slotLength'],
    clampPosition: p.clampSizing === 'auto' ? ['mountLength', 'clampWidth', 'clampSizing'] : ['clampPosition'],
    stopOpening: p.shoulderSizing === 'auto' ? ['shoulderSizing', 'stopPosition', 'opticalDiameter'] : ['stopOpening'] };
  const diagnostic = describeConflict(error, error.conflict, p, FIELDS);
  const keys = error.code === 'error.stopLength' && diagnostic.field
    ? ['stopPosition', p.stopPosition < p.mountLength ? 'stopThickness' : 'mountLength'] : error.fields || [];
  const fields = [diagnostic.field, ...keys].filter(Boolean).flatMap(key => aliases[key] || [key]);
  feedback.show({ ...error, fields, message: diagnostic.message }, { focus, preferredField: lastEditedField });
  assistance.compare(diagnostic, fields, error);
}
function enableFallback(reason = 'view.fallback') {
  $('oring-controls').hidden = $('clamp-controls').hidden = true;
  viewer?.dispose(); $('webgl-error').hidden = false;
  $('webgl-error').dataset.i18n = reason; $('webgl-error').textContent = t(reason);
  document.querySelectorAll('[data-view]').forEach(b => {
    b.disabled = b.dataset.view !== 'top';
    b.setAttribute('aria-pressed', String(!b.disabled && $('section-tools').hidden && $('optical-tools').hidden));
  });
  $('edges').disabled = true; $('wireframe').disabled = true; $('show-clamp').disabled = true;
  const help = document.querySelector('.viewer-bottom > span'); help.dataset.i18n = 'view.planHelp'; help.textContent = t('view.planHelp');
  viewer = createFallback($('viewport'));
  if (visibleModel) viewer.setMesh(visibleModel, viewOptions());
}
async function start() {
  // Do not fetch the WebGL renderer in SVG mode. A failed dynamic import
  // leaves the local kernel, section tools and downloads available.
  const svg = new URL(location.href).searchParams.get('view') === 'svg';
  const main = document.querySelector('main');
  main.inert = true;
  try {
    if (svg) enableFallback('view.requested');
    else if (!window.WebGL2RenderingContext) enableFallback();
    else {
      const { createViewer } = await import('./viewer.js');
      viewer = createViewer($('viewport'), () => setTimeout(enableFallback, 0));
    }
  } catch (error) { console.warn(error); enableFallback(); }
  finally { main.inert = false; }
  loadDraft(current);
  regenerate({ initial: true });
}
function viewOptions() { return { body: $('show-body').checked, sleeve: $('show-sleeve').checked, cartridge: $('show-cartridge').checked, retainer: $('show-retainer').checked, separated: $('separated').checked, clamp: $('show-clamp').checked, oRings: $('show-orings').checked }; }
function updatePartLabels() {
  const sample = $('preview-kind').value === 'coupon';
  for (const id of ['body', 'cartridge', 'retainer', 'sleeve']) {
    const label = $('show-' + id).nextElementSibling;
    const piece = visibleModel?.pieces.find(c => c.id === id);
    label.textContent = t(sample && piece ? piece.labelKey : label.dataset.i18n);
  }
}
function showModel() {
  if (!lastModel) return;
  const data = localizeModel(lastModel, getLanguage());
  const pieces = $('preview-kind').value === 'coupon' ? data.coupons : data.components;
  visibleModel = { ...data, pieces };
  updatePartLabels();
  try { viewer.setMesh(visibleModel, viewOptions()); }
  catch (error) { console.warn(error); enableFallback(); }
  inspector.update(visibleModel, pieces === data.coupons);
  optics.update(visibleModel, pieces === data.coupons);
}
function invalidate() {
  generation.cancel();
  requestID++; clearTimeout(debounce); corrections.cancel();
  lastModel = null; currentError = null;
  exportButtons.forEach(b => { b.disabled = true; }); loading.hidden = true;
  feedback.clear(); $('coupon-description').hidden = true; $('coupon-description').textContent = '';
  for (const key of ['oRingID', 'oRingSecondID', 'oRingPosition', 'oRingSecondPosition']) $(key).placeholder = t('controls.auto');
  setState('state.pending');
  inspector.invalidate();
  optics.invalidate();
  assistance.invalidate();
  $('results').classList.add('pending');
  for (const value of $('results').querySelectorAll('.stats strong')) value.textContent = '—';
  $('dimensions').replaceChildren();
  $('preview').classList.add('pending');
  $('dimensions').classList.add('stale'); $('longitudinal').classList.add('stale');
}
function updateSummary(data, { fresh = true, resetOptions = false } = {}) {
  const s = data.stats, p = data.parameters;
  if (fresh) {
    $('stat-diameter').textContent = `${fmt(s.diameter)} mm`;
    $('stat-height').textContent = `${fmt(s.totalLength)} mm`;
    $('stat-cells').textContent = fmt(s.cells, 0); $('stat-volume').textContent = `${fmt(s.volume / 1000)} cm³`;
    $('dimensions').replaceChildren(...summaryLines(data, getLanguage()).map(text => {
      const line = document.createElement('p'); line.textContent = text; return line;
    }));
    $('results').classList.remove('pending');
    $('preview').classList.remove('pending');
    $('dimensions').classList.remove('stale'); $('longitudinal').classList.remove('stale');
    $('coupon-description').textContent = t('summary.coupon', { description: data.couponDescription });
    $('coupon-description').hidden = false;
  }
  if (fresh) assistance.summary(lastModel);
  $('clamp-controls').hidden = p.mode !== 'slotted' || $('show-clamp').disabled;
  $('download-coupon').textContent = t('ui.sampleFile', { format: data.coupons.length > 1 ? 'ZIP' : 'STL' });
  for (const id of ['sleeve', 'cartridge', 'retainer']) {
    const present = data.components.some(piece => piece.id === id);
    $(`${id}-controls`).hidden = !present; $(`download-${id}`).hidden = !present;
  }
  $('separated-controls').hidden = data.components.length < 2;
  $('oring-controls').hidden = !data.dimensions.oRings || $('wireframe').disabled;
  const rings = data.dimensions.oRings;
  const sectionHelp = p.mode === 'slotted' ? 'ui.sectionSlottedRings' : rings?.external ? 'ui.sectionInsertRings' : p.construction === 'integral' ? 'ui.sectionIntegratedRings' : 'ui.sectionRings';
  const cartSection = p.construction !== 'integral' && {
    sleeve: 'ui.sectionCartridgeSleeve', slotted: 'ui.sectionCartSlots',
    insert: p.construction === 'visor' ? 'ui.sectionRecess' : 'ui.sectionInsertPlug',
  }[p.mode];
  document.querySelector('[data-i18n="ui.sectionHelp"]').textContent = t(cartSection || (rings ? sectionHelp : 'ui.sectionHelp'));
  if (fresh && rings) {
    const [first, second] = rings.grooves;
    $('oRingID').placeholder = formatRingID(first, getLanguage());
    $('oRingPosition').placeholder = fmt(first.x, 3);
    if (second) {
      $('oRingSecondPosition').placeholder = fmt(second.x, 3);
      $('oRingSecondID').placeholder = formatRingID(second, getLanguage());
    }
  }
  if (resetOptions) for (const id of ['body', 'sleeve', 'cartridge', 'retainer']) $(`show-${id}`).checked = true;
}
function regenerate({ focusErrors = false, initial = false } = {}) {
  invalidate();
  const draft = assessDraft(), { result, error } = draft;
  assistance.setDraft(draft);
  if (error) {
    generation.dispose();
    const { conflict, choices } = planCorrections(draft, lastEditedField, FIELDS, lastValid);
    Object.assign(error, { conflict, verified: [], checking: choices.length > 0 });
    setState('state.invalid'); showError(error, focusErrors);
    corrections.verify(error, choices, draft.input, assistance.corrections);
    analytics.error('configuration', current.mode); return;
  }
  const parameters = result.p;
  const id = requestID; setState('state.generating'); loading.hidden = false;
  message('status.calculating');
  const fail = error => {
    if (id !== requestID) return;
    loading.hidden = true;
    setState(error.code === 'error.workerStart' ? 'state.unavailable' : 'state.failed');
    showError(error, focusErrors);
    const workerError = ['error.workerStart', 'error.workerRun'].includes(error.code);
    analytics.error(error.code === 'error.timeout' ? 'timeout' : workerError ? 'worker' : 'geometry', current.mode);
  };
  generation.run({ parameters }, data => {
    if (id !== requestID) return;
    if (!data.ok) { fail(data.error); return; }
    loading.hidden = true;
    lastModel = displayedModel = data;
    lastValid = draft.input;
    editing = undefined;
    updateSummary(localizeModel(data, getLanguage()), { resetOptions: true }); showModel();
    setState('state.ready');
    message('status.ready', { count: data.components.length + data.coupons.length, triangles: fmt(data.stats.triangles, 0) });
    exportButtons.forEach(b => { b.disabled = b.hidden; });
    analytics.generated(data.parameters, { initial });
  }, code => fail(new ModelError(code)));
}
function loadDraft(p, notice) {
  setUndo(); lastValid = editing = undefined;
  current = p; currentNotice = notice; lastEditedField = undefined;
  $('import-notice').textContent = notice ? t(notice.key, notice.params) : '';
  renderControls(form, p);
}
form.addEventListener('input', event => {
  invalidate();
  const key = event.target.id === 'metric-pitch' ? 'threadPitch' : event.target.name;
  if (!applying) {
    if (event.target.type !== 'number') { setUndo(); lastValid = undefined; }
    else if (editing !== event.target) {
      setUndo({ field: key, value: current[key] });
      editing = event.target;
    }
  }
  lastEditedField = key;
  if (key === 'openingMode') switchRingSizing(form);
  if (['position', 'shape', 'construction', 'retention'].includes(key)) {
    loadDraft(drafts.change(current, key, event.target.value));
    form.querySelector('[name="' + key + '"]:checked, select[name="' + key + '"]')?.focus({ preventScroll: true });
  } else {
    if (key === 'stop' || key === 'oRingCount') {
      const next = drafts.change(current, key, event.target.value);
      for (const field of ['bridge', 'sleeveFrontGap']) {
        if (!Object.is(current[field], next[field])) form.elements[field].value = next[field];
      }
    } else if (['bridge', 'sleeveFrontGap', 'slotSizing', 'slotLength'].includes(key)) {
      drafts.protect(current);
    }
    current = readControls(form);
    updateControls(form, current);
  }
  message('status.pending');
  assistance.setDraft(assessDraft());
  debounce = setTimeout(regenerate, 550);
});
form.addEventListener('submit', event => { event.preventDefault(); regenerate({ focusErrors: true }); });
form.addEventListener('click', event => {
  const field = event.target.closest('[data-measurement]')?.dataset.measurement;
  if (field) {
    const input = form.elements.namedItem(field);
    if (input && !input.disabled) feedback.focus(input);
    return;
  }
  if (event.target.id === 'reset-parameters') {
    loadDraft(drafts.reset(current));
    $('reset-parameters').focus({ preventScroll: true });
    regenerate();
  }
});
$('language').addEventListener('change', event => {
  setLanguage(event.target.value, languageStorage); translatePage(); translateControls(form);
  state.textContent = t(stateKey);
  if (displayedModel) updateSummary(localizeModel(displayedModel, getLanguage()), { fresh: Boolean(lastModel) });
  if (currentError) showError(currentError);
  else status.textContent = t(statusText.key, statusText.key === 'status.ready' && lastModel
    ? { count: lastModel.components.length + lastModel.coupons.length, triangles: fmt(lastModel.stats.triangles, 0) } : statusText.params);
  if (currentNotice) $('import-notice').textContent = t(currentNotice.key, currentNotice.params);
  viewer?.refreshLabels();
  updatePartLabels();
  inspector.translate();
  optics.translate();
  if (undo) undoButton.textContent = t('predict.undo');
  assistance.refresh();
});

document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
  optics.close();
  inspector.close();
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b === button))); viewer.setView(button.dataset.view);
}));
$('edges').addEventListener('change', event => viewer.setEdges(event.target.checked));
$('wireframe').addEventListener('change', event => {
  viewer.setWireframe(event.target.checked);
  $('edges').disabled = event.target.checked;
});
for (const id of ['show-body', 'show-sleeve', 'show-cartridge', 'show-retainer', 'separated', 'show-clamp', 'show-orings']) $(id).addEventListener('change', () => viewer.setOptions(viewOptions()));
$('preview-kind').addEventListener('change', showModel);
for (const button of exportButtons) button.addEventListener('click', () => {
  if (!lastModel || button.disabled || button.hidden) return;
  const file = exportFile(lastModel, button.dataset.export, getLanguage());
  if (!file) return;
  saveFile(file);
  analytics.download({ mode: lastModel.parameters.mode, kind: file.kind, format: file.name.split('.').pop() });
});
$('choose-config').addEventListener('click', () => $('import-config').click());
$('import-config').addEventListener('change', async event => {
  const file = event.target.files[0]; if (!file) return;
  invalidate(); setUndo(); currentNotice = null; $('import-notice').textContent = ''; message('status.pending');
  const importID = requestID;
  try {
    if (file.size > 100000) throw new ModelError('error.fileSize');
    const raw = await file.text(); if (requestID !== importID) return;
    let input; try { input = JSON.parse(raw); } catch { throw new ModelError('error.invalidConfig'); }
    const { config, notice } = toEditorConfig(input);
    drafts.remember(current);
    drafts.protect(config);
    loadDraft(config, notice); regenerate({ focusErrors: true });
  } catch (error) {
    if (requestID !== importID) return;
    setState('state.invalid');
    showError({ code: 'error.import', cause: error.code ? error : new ModelError('error.invalidConfig'), fields: [] }, true);
    analytics.error('import', current.mode);
  } finally { event.target.value = ''; }
});
window.addEventListener('pagehide', () => {
  requestID++; clearTimeout(debounce); corrections.cancel();
  generation.dispose(); optics.close(); viewer?.dispose();
});
window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
start();
