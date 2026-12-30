// Run from the isolated source tree. No imports from the candidate application.
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import Module from 'manifold-3d';
import { exerciseResolution } from './resolution.mjs';
import { exerciseAnalysis } from './analysis.mjs';
import { checkPackage, collectEvents } from './interchange.mjs';

const load = name => import(pathToFileURL(resolve('src', name + '.js')));
const recovering = process.argv[2] === 'recover';
const comparing = process.argv[2] === 'compare';
const library = comparing || process.argv[2] === 'library';
const current = library || recovering || process.argv[2] === 'candidate';
const { AXES, resolveMatrix, matrixDefaults, createDrafts, choiceConflict, componentIds } = await load('matrix');
const { FIELDS, groupsFor } = await load('controls');
const { fieldPresentation, measurementGuideData, groupLabel, groupSummary } = await load('field-text');
const { detailFields } = await load('measurement-guide');
const { sectionDimensions } = await load(current ? 'ui/section' : 'section-dimensions');
const config = await load(current ? 'io/config' : 'config');
const { validateConfig, toEditorConfig, serializeConfig } = config;
const { defaultsForMode } = current ? await load('io/legacy') : config;
const { defaultsForDesign } = current ? await load('io/historical') : config;
const { assess } = await load('prediction');
const { generateAssembly } = await load('assembly');
const { createOpticalAudit, opticalInput } = await load('optics');
const { exportFile } = await load('exports');
const analytics = await load('analytics');
const downloadEvent = current ? (await load('application/public')).downloadEvent
  : (mode, file) => ({ mode, kind: file.kind, format: file.name.split('.').pop() });
const exchanged = [];
const { encodeSTL } = await load(current ? 'io/stl' : 'stl');
const { encodeZIP } = await load('zip');
const { packageNotes, localizeModel, summaryLines } = await load('model-text');
const hash = data => createHash('sha256').update(data).digest('hex');
const digest = value => hash(JSON.stringify(value, (_, v) =>
  typeof v === 'number' && !Number.isFinite(v) ? String(v) : v));
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const records = { matrix: {}, transitions: {}, edits: {}, inputs: {}, models: {}, forms: {} };
const visible = new Set();
function presentation(model) {
  const { parameters: p } = model;
  const { planes, items } = sectionDimensions(model);
  const { inside, valid, rear, front, stop, face, lens } = planes;
  const localized = {};
  for (const lang of ['es', 'en']) {
    const groups = groupsFor(p).filter(([, fields]) => fields.some(f => f.show(p)));
    const { measurements, onRim, caption, orientation } = measurementGuideData(p, lang);
    // The drawing consumes identities, labels and values. Field help belongs
    // to the form and is compared in full by recordForm below.
    const marks = measurements.map(m => [m.field, m.symbol, m.unit, m.label, m.value]);
    localized[lang] = {
      groups: digest(groups.map(([key, , advanced]) =>
        [key, groupLabel(key, p, lang), advanced ? groupSummary(key, p, lang) : null])),
      guide: digest([onRim, caption, orientation, marks, detailFields(p)]),
      summary: digest(summaryLines(localizeModel(model, lang), lang)),
    };
  }
  return {
    planes: { inside, valid, rear, front, stop, face, lens },
    dimensions: items.map(item => [item.id, digest(item)]),
    projections: [...model.components, ...model.coupons].map(piece =>
      digest([piece.id, piece.bounds, piece.plan, piece.longitudinal, piece.sectorCut, piece.slotCut])),
    localized,
  };
}
function recordForm(id, p) {
  records.forms[id] = groupsFor(p).map(([group, fields, advanced]) => ({
    group, advanced: !!advanced, fields: fields.filter(f => f.show(p)).map(f => {
      visible.add(f.key);
      return [f.key, digest([f.options, f.step, !!f.checkbox, !!f.nullable, !!f.segmented,
        fieldPresentation(f, p, 'es'), fieldPresentation(f, p, 'en')])];
    }),
  }));
}
const problem = e => {
  if (!e.code?.startsWith('error.')) throw e;
  return { code: e.code, fields: e.fields, params: e.params };
};
const axes = { ...AXES, oRingCount: ['none', 'one', 'two'] };
const rows = Object.entries(axes).reduce((a, [key, values]) =>
  a.flatMap(p => values.map(v => ({ ...p, [key]: v }))), [{}]);
const cases = [];
for (const row of rows) {
  const id = Object.values(row).join('/');
  try { resolveMatrix(row); }
  catch (e) { records.matrix[id] = problem(e); continue; }
  let p = matrixDefaults(row);
  if (recovering) {
    const { readRecovery, STORAGE_VERSION } = await load('io/recovery');
    const { createSession } = await load('application/session/editor');
    const saved = { parameters: p, bank: createDrafts().snapshot(), lastValid: p };
    const { current, backup } = readRecovery({ version: STORAGE_VERSION, enabled: true,
      revision: 1, savedAt: 1, verified: true }, structuredClone(saved), structuredClone(saved));
    assert.deepEqual(current.parameters, p);
    assert.deepEqual(backup.parameters, p);
    const noop = () => {};
    let generated;
    const editor = createSession(matrixDefaults(), {
      bank: createDrafts(), assess, checks: { cancel: noop }, render: noop,
      view: { lock: noop, history: noop, pending: noop, evaluated: noop, generating: noop },
      generation: { cancel: noop, run({ parameters }) { generated = parameters; } },
    });
    editor.restore(current);
    assert.deepEqual(generated, assess(p).result.p);
    p = editor.draft;
  }
  recordForm(id, p);
  // Extra snapshots exercise controls hidden by the example values. These
  // are editor drafts, not additional mesh or fit claims.
  recordForm(id + '/manual', { ...p, frontFace: 'measured', openingMode: 'custom',
    chamferMode: 'custom', shoulderSizing: 'custom', cartSizing: 'fixed', slotSizing: 'custom',
    clampSizing: 'custom', perimeterPolicy: 'close', sleeveLip: true, ribCount: 2, innerFit: -0.1 });
  records.matrix[id] = { components: componentIds(p), defaults: digest(p) };
  cases.push([id, p]);
  for (const [field, values] of Object.entries(axes)) {
    if (!FIELDS.find(f => f.key === field).show(p)) continue;
    for (const v of values) {
      if (p[field] === v || (field === 'oRingCount' && v === 'none' && p.retention === 'rings')
          || choiceConflict(p, field, v)) continue;
      const next = createDrafts().change(p, field, v);
      records.transitions[id + '/' + field + '=' + v] = digest([next, serializeConfig(validateConfig(next).p)]);
    }
  }
  for (const f of FIELDS) {
    if (!f.step || !f.show(p) || !Number.isFinite(p[f.key])) continue;
    for (const sign of [-1, 1]) {
      const value = Number((p[f.key] + sign * f.step).toPrecision(14));
      const { result, limits, error } = assess({ ...p, [f.key]: value });
      records.edits[id + '/' + f.key + '/' + sign] = {
        value, limits: digest(limits), ...(error ? problem(error) : { solution: digest(result) }),
      };
    }
  }
}

const housing = read('tests/fixtures/v4/captured_housing.json');
const earlier = structuredClone(housing);
const designs = [...cases];
if (library) {
  const { backup, readBackup, planRestore, candidates } = await load('io/library');
  const originals = cases.map(([name, p], i) => ({
    id: String(i).padStart(32, '0'), name, createdAt: 1, updatedAt: 1,
    config: serializeConfig(validateConfig(p).p),
  }));
  const rows = candidates(readBackup(JSON.parse(backup(originals))), []);
  const restored = planRestore(rows, rows.map(() => 'add'), [], assert.fail, 2);
  assert.deepEqual(restored, JSON.parse(JSON.stringify(originals)));
  for (const [i, design] of restored.entries()) cases[i] = [design.name, toEditorConfig(design.config).config];
}
delete earlier.grid.gridStandOff;
const samples = {
  flat: { diameter: 42, height: 7 }, v1: { schemaVersion: 1, hexSize: 3.5, wall: 0.45, height: 3 },
  housing, earlier,
};
for (const name of readdirSync('examples', { recursive: true }).filter(x => x.endsWith('.json')).sort()) {
  samples[name.replaceAll('\\', '/')] = read('examples/' + name);
}
for (const [name, raw] of Object.entries(samples)) {
  const { config, notice } = toEditorConfig(raw);
  designs.push(['file/' + name, config]);
  recordForm(name, config);
  const json = serializeConfig(validateConfig(config).p);
  const roundtrip = serializeConfig(validateConfig(toEditorConfig(json).config).p);
  assert.deepEqual(roundtrip, json, name);
  exchanged.push({ id: name, data: JSON.stringify(json, null, 2) });
  records.inputs[name] = { version: json.schemaVersion, calculation: json.calculation, notice, json: digest(json) };
  if (['flat', 'v1', 'housing', 'earlier'].includes(name)) cases.push([name, config]);
}
assert.equal(visible.size, 81, 'Unobserved form fields');
// Direct library calls can still receive pre-matrix parameters. Exercise that
// path before upgrading the input, in addition to the editor round trips.
cases.push(['sleeveV3', defaultsForMode('sleeve')], ['sleeveV4', defaultsForDesign('sleeve')]);
const invalid = {
  empty: {}, unsupported: { schemaVersion: 99 }, missingGroups: { schemaVersion: 5, mount: {} },
  oldPlug: { schemaVersion: 3, mode: 'outer', construction: 'retainer', retainerHole: 20 },
  wrongType: { schemaVersion: 1, diameter: '40' },
};
for (const [name, raw] of Object.entries(invalid)) {
  assert.throws(() => validateConfig(toEditorConfig(raw).config), e => {
    records.inputs[name] = problem(e);
    return true;
  });
}

// The v3 library output also names the brand in the Manada note.
// Preserve the entire description, including the dimensions of the cut.
// Rebuild each expected archive with the frozen ZIP implementation. Compare
// all bytes, including CRC, directory, entry order and localized notes.
function archive(model, action, language, publicFile) {
  const result = exportFile(model, action, language);
  const raw = hash(new Uint8Array(result.data));
  const file = { name: result.name, type: result.type, kind: result.kind, raw };
  if (result.type !== 'application/zip') return file;
  const coupon = action === 'coupon', label = coupon ? 'probeta' : 'conjunto';
  const parts = coupon ? model.coupons : model.components;
  checkPackage(result, parts, model.parameters, publicFile);
  const notes = packageNotes(model, label, language);
  let updated = notes.replace(/^Killflash · ALPHA TACTICAL · JSON v([345]) · /, 'Killflash · ALPHA WOLVES TACTICAL · JSON v$1 · ');
  if (model.parameters.schemaVersion === 3)
    updated = updated.replace(/^Manada · ALPHA TACTICAL: /m, 'Manada · ALPHA WOLVES TACTICAL: ');
  const prefix = result.name.slice(0, -4);
  const files = parts.map(p => ({ name: prefix + '_' + p.id + '.stl', data: encodeSTL(p.positions, p.indices) }));
  files.push({ name: 'configuracion_v' + model.parameters.schemaVersion + '.json', data: JSON.stringify(serializeConfig(model.parameters), null, 2) },
    { name: 'LEEME.txt', data: updated });
  return { ...file, updated: hash(new Uint8Array(encodeZIP(files))) };
}

const checks = exerciseResolution(designs, FIELDS, assess, digest, problem);
records.resolutions = checks.cases;
records.coverage = checks.stats;
console.log('Dimension probes', checks.stats);
const wasm = await Module();
wasm.setup();
for (const [id, input] of cases) {
  const model = generateAssembly(wasm, input);
  if (comparing) {
    const { describeDesign, compareRows } = await load('ui/comparison');
    const { createTranslator } = await load('i18n');
    const [es,en] = ['es','en'].map(lang => describeDesign(model, createTranslator(lang)));
    const rows = compareRows(es, en);
    assert.ok(rows.length && rows.every(row => !row.changed), id);
    assert.equal(rows.length, es.length, 'Duplicate metrics for ' + id);
    assert.equal(rows.find(r => r.id === 'total').value, model.stats.totalLength);
    assert.equal(rows.find(r => r.id === 'parts').value, model.components.length);
    assert.equal(rows.find(r => r.id === 'cells').value, model.stats.cells);
  }
  const audit = createOpticalAudit(wasm, opticalInput(model));
  try {
    const sample = { angle: 9, azimuth: 37 };
    const pieces = [...model.components, ...model.coupons];
    const stl = pieces.map(p => hash(new Uint8Array(encodeSTL(p.positions, p.indices))));
    const json = hash(JSON.stringify(serializeConfig(model.parameters)));
    const optics = hash(JSON.stringify([audit.measure(sample), audit.curve(sample)]));
    const files = {}, publicFile = exportFile(model, 'config', 'es').data;
    exchanged.push({ id, data: publicFile, stl });
    for (const lang of ['es', 'en']) {
      for (const action of [...model.components.map(p => p.id), 'config']) {
        const { name, type, kind, data } = exportFile(model, action, lang);
        const file = { name, type, kind, raw: hash(typeof data === 'string' ? data : new Uint8Array(data)) };
        if (lang === 'en') assert.deepEqual(file, files[action], id + ' ' + action);
        files[lang === 'es' ? action : 'en/' + action] = file;
      }
      for (const action of ['all', 'coupon']) files[lang + '/' + action] = archive(model, action, lang, publicFile);
    }
    const events = collectEvents(analytics, downloadEvent, model, files, current);
    records.models[id] = {
      stats: model.stats, dimensions: model.dimensions, audit: digest(model.audit),
      analysis: exerciseAnalysis(model, audit, digest),
      presentation: presentation(model),
      parts: pieces.map(p => p.id), stl, json, optics, files, events,
      signature: hash(JSON.stringify([stl, json, optics])),
    };
  } finally { audit.dispose(); }
}
writeFileSync('exchange.json', JSON.stringify(exchanged));
writeFileSync('results.json', JSON.stringify(records));
console.log('Verified', cases.length, 'assemblies in isolated process');
