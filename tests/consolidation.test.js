import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { AXES, createDrafts, choiceConflict, componentIds, matrixDefaults } from '../src/matrix.js';
import { toEditorConfig, validateConfig, serializeConfig } from '../src/config.js';
import { constructionLabel } from '../src/model-text.js';
import { createTranslator } from '../src/i18n.js';
import { FIELDS } from '../src/controls.js';
import { createCorrectionQueue } from '../src/corrections.js';
import { references, manifest, verify } from '../scripts/reference.mjs';
import { exportFile } from '../src/exports.js';

const file = path => JSON.parse(readFileSync(path));
const axes = { ...AXES, oRingCount: ['none', 'one', 'two'] };
const selection = p => Object.keys(axes).map(key => p[key]);
const normalize = p => JSON.parse(JSON.stringify(serializeConfig(validateConfig(p).p)));

test('all available single-step changes and returns preserve the mounting choices', () => {
  let total = 0;
  for (const { config, id } of references()) {
    for (const [field, values] of Object.entries(axes)) {
      if (!FIELDS.find(f => f.key === field).show(config)) continue;
      for (const value of values) {
        if (value === config[field] || (field === 'oRingCount' && value === 'none' && config.retention === 'rings')) continue;
        if (choiceConflict(config, field, value)) continue;
        const drafts = createDrafts();
        const next = drafts.change(config, field, value);
        const context = id + ' → ' + field + '=' + value;
        assert.equal(validateConfig(next).p[field], value, context);
        const back = drafts.change(next, field, config[field]);
        assert.deepEqual(selection(validateConfig(back).p), selection(config), context);
        total++;
      }
    }
  }
  assert.equal(total, 691);
});

test('part counts include the independent sleeve and exclude commercial hardware in both languages', () => {
  for (const { config } of references()) {
    const expected = { integral: 1, visor: 2, retainer: 3 }[config.construction] + Number(config.mode === 'sleeve');
    assert.equal(componentIds(config).length, expected);
    for (const lang of ['es','en'])
      assert.equal(parseInt(constructionLabel(config, createTranslator(lang))), expected);
  }
});

test('public examples are current, reproducible and distinct from migration fixtures', () => {
  const guide = readFileSync('docs/EJEMPLOS.md','utf8');
  const links = [...guide.matchAll(/\(\.\.\/(examples\/[^)]+\.json)\)/g)].map(m => m[1]);
  const current = readdirSync('examples/v5').filter(f => f.endsWith('.json')).map(f => 'examples/v5/' + f);
  assert.deepEqual([...new Set(links)].sort(), current.sort());
  for (const path of current) {
    const saved = file(path);
    assert.equal(saved.schemaVersion, 5);
    assert.deepEqual(normalize(toEditorConfig(saved).config), saved, path);
  }
});

test('reject unrelated objects and invalid field types before HTML inputs can coerce them', () => {
  for (const raw of [{}, { unrelated: 1 }, { diameter: [30] }, { height: '8' }])
    assert.throws(() => toEditorConfig(raw), { code: 'error.invalidConfig' });
  assert.equal(toEditorConfig({ diameter: 39 }).config.diameter, 39);
  for (const v of [[40], {}, true, '40']) {
    const raw = file('examples/v5/insert.json');
    raw.optic.diameter = v;
    assert.throws(() => toEditorConfig(raw), { code: 'error.invalidConfig' });
  }
  const input = file('examples/v5/insert.json');
  input.grid.opticalDiameter = null;
  assert.ok(validateConfig(toEditorConfig(input).config).p);
});

test('verification rejects changed and missing records, independently of timing and order', () => {
  const rows = file('tests/fixtures/reference.json');
  assert.deepEqual(Object.keys(rows).sort(), [...references()].map(r => r.id).sort());
  const a = { id: 'a', signatures: { stl: ['1'], json: '2', optics: '3' } };
  const b = { ...a, id: 'b' };
  assert.deepEqual(manifest([a,b]), manifest([b,{...a,metrics:{generation: 1}}]));
  assert.throws(() => manifest([a,a]), /Duplicate/);
  assert.throws(() => verify([a], 'tests/fixtures/reference.json'), /regression/);
  for (const key of ['stl','json','optics'])
    assert.notDeepEqual(manifest([a]), manifest([{...a,signatures:{ ...a.signatures, [key]:'changed' }}]));
});

test('no file can be produced for a missing piece or an invalidated model', () => {
  assert.equal(exportFile(null,'all','es'),null);
  const model = { parameters: matrixDefaults(), components: [{id:'body'}] };
  assert.equal(exportFile(model,'sleeve','es'),null);
});

test('late corrections, blocked workers and failed message copies cannot enable a proposal', () => {
  const input = matrixDefaults();
  const choice = { field: 'height', value: 6 };
  let message, terminated = 0, updates = 0;
  const task = { postMessage() { message = this.onmessage; }, terminate() { terminated++; } };
  const queue = createCorrectionQueue(() => task);
  const error = { verified: [], checking: true };
  const notify = () => { updates++; };
  queue.verify(error, [choice], input, notify);
  queue.cancel();
  message({ data: { id: 1, checkOnly: true, ok: true } });
  assert.equal(updates,0);
  assert.equal(terminated,1);
  task.postMessage = () => { throw Error('clone'); };
  queue.verify(error,[choice],input,notify);
  createCorrectionQueue(() => { throw Error('blocked'); }).verify(error,[choice],input,notify);
  assert.deepEqual(error,{ verified: [], checking: false });
  assert.equal(updates,2);
});
