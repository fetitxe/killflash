import './palette.css';
import './styles.css';
import './brand.css';
import './form.css';
import './inspector.css';
import './assistance.css';
import './optical.css';
import { createOpticalView } from './optical-view.js';
import { createAssistance } from './assistance-ui.js';
import { describeConflict } from './diagnostics.js';
import { assess, planCorrections } from './prediction.js';
import { createInspector } from './inspector.js';
import { toEditorConfig, serializeConfig } from './config.js';
import { createDrafts, matrixDefaults } from './matrix.js';
import { FIELDS, renderControls, readControls, updateControls, translateControls, switchRingSizing } from './controls.js';
import { encodeSTL } from './stl.js';
import { encodeZIP } from './zip.js';
import { createViewer } from './viewer.js';
import { createFallback } from './fallback.js';
import { createValidationFeedback } from './validation-ui.js';
import { t, getLanguage, setLanguage, readLanguage, translatePage, formatNumber } from './i18n.js';
import { localizeModel, summaryLines, packageNotes, formatRingID } from './model-text.js';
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
let current = matrixDefaults(), viewer, worker, lastModel, displayedModel, requestID = 0, timeout, debounce;
let visibleModel, lastEditedField, currentError, currentNotice;
let stateKey = 'state.preparing', statusText = { key: 'status.initializing' };
const fmt = formatNumber;
const inspector = createInspector(form, feedback.focus, () => optics.close());
const optics = createOpticalView(inspector);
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

// One worker per invalid revision, one proposal at a time. invalidate()
// cancels this queue on edits, import, reset or a new generation request.
function verifyCorrections(error, choices, input) {
  if (!choices.length) return;
  const id = requestID;
  let instance;
  const finish = () => {
    if (id !== requestID || currentError !== error) return;
    clearTimeout(timeout);
    instance?.terminate(); worker = null;
    error.checking = false;
    assistance.corrections(error);
  };
  try {
    instance = new Worker(new URL('./generator.worker.js', import.meta.url), { type: 'module' });
    worker = instance;
  } catch { finish(); return; }
  const next = () => {
    if (id !== requestID || currentError !== error) return;
    const choice = choices.shift();
    if (!choice) { finish(); return; }
    instance.onmessage = ({ data }) => {
      if (data.id !== requestID || currentError !== error || worker !== instance) return;
      if (data.ok && data.checkOnly) error.verified.push(choice);
      next();
    };
    const candidate = assess({ ...input, [choice.field]: choice.value });
    if (!candidate.result) { next(); return; }
    instance.postMessage({ id, checkOnly: true, parameters: candidate.result.p });
  };
  instance.onerror = finish;
  timeout = setTimeout(finish, 25000);
  next();
}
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
  $('oring-controls').hidden = true;
  viewer?.dispose(); $('webgl-error').hidden = false;
  $('webgl-error').dataset.i18n = reason; $('webgl-error').textContent = t(reason);
  document.querySelectorAll('[data-view]').forEach(b => {
    b.disabled = b.dataset.view !== 'top';
    b.setAttribute('aria-pressed', String(!b.disabled && $('section-tools').hidden && $('optical-tools').hidden));
  });
  $('edges').disabled = true; $('wireframe').disabled = true; $('show-clamp').disabled = true;
  const help = document.querySelector('.viewer-bottom > span'); help.dataset.i18n = 'view.planHelp'; help.textContent = t('view.planHelp');
  viewer = createFallback($('viewport'));
  if (visibleModel) { viewer.setMesh(visibleModel); viewer.setOptions(viewOptions()); }
}
try {
  if (new URL(window.location.href).searchParams.get('view') === 'svg') enableFallback('view.requested');
  else viewer = createViewer($('viewport'), () => setTimeout(enableFallback, 0));
} catch (error) { console.warn(error); enableFallback(); }
function viewOptions() { return { body: $('show-body').checked, sleeve: $('show-sleeve').checked, cartridge: $('show-cartridge').checked, retainer: $('show-retainer').checked, separated: $('separated').checked, clamp: $('show-clamp').checked, oRings: $('show-orings').checked }; }
function showModel() {
  if (!lastModel) return;
  const data = localizeModel(lastModel, getLanguage());
  const pieces = $('preview-kind').value === 'coupon' ? data.coupons : data.components;
  visibleModel = { ...data, pieces };
  try { viewer.setMesh(visibleModel); viewer.setOptions(viewOptions()); }
  catch (error) { console.warn(error); enableFallback(); }
  inspector.update(visibleModel, pieces === data.coupons);
  optics.update(visibleModel, pieces === data.coupons);
}
function invalidate() {
  requestID++; clearTimeout(timeout); clearTimeout(debounce); worker?.terminate(); worker = null;
  lastModel = null; currentError = null;
  exportButtons.forEach(b => { b.disabled = true; }); loading.hidden = true;
  feedback.clear(); $('coupon-description').hidden = true; $('coupon-description').textContent = '';
  for (const key of ['oRingID', 'oRingSecondID', 'oRingPosition', 'oRingSecondPosition']) $(key).placeholder = t('controls.auto');
  setState('state.pending');
  inspector.invalidate();
  optics.invalidate();
  assistance.invalidate();
  $('results').classList.add('pending');
  $('preview').classList.add('pending');
  $('dimensions').classList.add('stale'); $('longitudinal').classList.add('stale');
}
function updateSummary(data, { fresh = true, resetOptions = false } = {}) {
  const s = data.stats, p = data.parameters;
  $('stat-diameter').textContent = `${fmt(s.diameter)} mm`;
  $('stat-height').textContent = `${fmt(s.totalLength)} mm`;
  $('stat-cells').textContent = fmt(s.cells, 0); $('stat-volume').textContent = `${fmt(s.volume / 1000)} cm³`;
  $('dimensions').replaceChildren(...summaryLines(data, getLanguage()).map(text => {
    const line = document.createElement('p'); line.textContent = text; return line;
  }));
  if (fresh) {
    $('results').classList.remove('pending');
    $('preview').classList.remove('pending');
    $('dimensions').classList.remove('stale'); $('longitudinal').classList.remove('stale');
    $('coupon-description').textContent = t('summary.coupon', { description: data.couponDescription });
    $('coupon-description').hidden = false;
  }
  if (fresh) assistance.summary(lastModel);
  $('sleeve-controls').hidden = p.mode !== 'sleeve'; $('clamp-controls').hidden = p.mode !== 'slotted'; $('download-sleeve').hidden = p.mode !== 'sleeve';
  for (const id of ['cartridge', 'retainer']) {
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
    const { conflict, choices } = planCorrections(draft, lastEditedField, FIELDS, lastValid);
    Object.assign(error, { conflict, verified: [], checking: choices.length > 0 });
    setState('state.invalid'); showError(error, focusErrors);
    verifyCorrections(error, choices, draft.input);
    analytics.error('configuration', current.mode); return;
  }
  const parameters = result.p;
  const id = requestID; setState('state.generating'); loading.hidden = false;
  message('status.calculating');
  let instance;
  try { instance = new Worker(new URL('./generator.worker.js', import.meta.url), { type: 'module' }); worker = instance; }
  catch { loading.hidden = true; setState('state.unavailable'); showError(new ModelError('error.workerStart'), focusErrors); analytics.error('worker', current.mode); return; }
  const fail = error => {
    if (id !== requestID || worker !== instance) return;
    clearTimeout(timeout); loading.hidden = true; instance.terminate(); worker = null;
    setState('state.failed'); showError(error, focusErrors);
    analytics.error(error.code === 'error.timeout' ? 'timeout' : error.code === 'error.workerRun' ? 'worker' : 'geometry', current.mode);
  };
  instance.onerror = event => { event.preventDefault(); fail(new ModelError('error.workerRun')); };
  instance.onmessage = ({ data }) => {
    if (data.id !== requestID || worker !== instance) return;
    if (!data.ok) { fail(data.error); return; }
    clearTimeout(timeout); loading.hidden = true; instance.terminate(); worker = null;
    lastModel = displayedModel = data;
    lastValid = draft.input;
    editing = undefined;
    updateSummary(localizeModel(data, getLanguage()), { resetOptions: true }); showModel();
    setState('state.ready');
    message('status.ready', { count: data.components.length + data.coupons.length, triangles: fmt(data.stats.triangles, 0) });
    exportButtons.forEach(b => { b.disabled = false; });
    analytics.generated(data.parameters, { initial });
  };
  timeout = setTimeout(() => fail(new ModelError('error.timeout')), 25000);
  instance.postMessage({ id, parameters });
}
function loadDraft(p, notice) {
  setUndo(); lastValid = editing = undefined;
  current = p; currentNotice = notice; lastEditedField = undefined;
  $('import-notice').textContent = notice ? t(notice.key, notice.params) : '';
  renderControls(form, p);
}
loadDraft(current);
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
    loadDraft(drafts.reset(current)); regenerate();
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
  viewer.refreshLabels();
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
function save(data, name, type, kind) {
  const url = URL.createObjectURL(new Blob([data], { type })), anchor = document.createElement('a');
  anchor.href = url; anchor.download = name; document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  analytics.download({ mode: lastModel.parameters.mode, kind, format: type === 'model/stl' ? 'stl' : type === 'application/zip' ? 'zip' : 'json' });
}
function stem(kind) { const p = lastModel.parameters; return `killflash_v${p.schemaVersion}_${p.mode}_${p.construction}${p.retention === 'threaded' ? '_threaded' : ''}_${kind}_mm`; }
function packagePieces(pieces, kind) {
  const prefix = stem(kind);
  const files = pieces.map(c => ({ name: `${prefix}_${c.id}.stl`, data: encodeSTL(c.positions, c.indices) }));
  files.push({ name: `configuracion_v${lastModel.parameters.schemaVersion}.json`, data: JSON.stringify(serializeConfig(lastModel.parameters), null, 2) },
    { name: 'LEEME.txt', data: packageNotes(lastModel, kind, getLanguage()) });
  save(encodeZIP(files), `${prefix}.zip`, 'application/zip', kind === 'probeta' ? 'coupon' : 'assembly');
}
for (const button of exportButtons) button.addEventListener('click', () => {
  if (!lastModel || button.disabled) return;
  const action = button.dataset.export;
  if (['body', 'sleeve', 'cartridge', 'retainer'].includes(action)) {
    const c = lastModel.components.find(c => c.id === action); if (c) save(encodeSTL(c.positions, c.indices), `${stem('completo')}_${c.id}.stl`, 'model/stl', action);
  } else if (action === 'all') packagePieces(lastModel.components, 'conjunto');
  else if (action === 'coupon') {
    if (lastModel.coupons.length > 1) packagePieces(lastModel.coupons, 'probeta');
    else { const c = lastModel.coupons[0]; save(encodeSTL(c.positions, c.indices), `${stem('probeta')}_${c.id}.stl`, 'model/stl', 'coupon'); }
  } else if (action === 'config') save(JSON.stringify(serializeConfig(lastModel.parameters), null, 2), `${stem('configuracion')}.json`, 'application/json', 'config');
});
$('choose-config').addEventListener('click', () => $('import-config').click());
$('import-config').addEventListener('change', async event => {
  const file = event.target.files[0]; if (!file) return;
  invalidate(); setUndo(); message('status.pending');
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
window.addEventListener('pagehide', () => { clearTimeout(timeout); clearTimeout(debounce); worker?.terminate(); viewer?.dispose(); });
window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
regenerate({ initial: true });
