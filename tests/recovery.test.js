import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createDrafts, matrixDefaults, choiceConflict, AXES } from '../src/matrix.js';
import { references } from '../scripts/reference.mjs';
import { FIELDS } from '../src/domain/catalog.js';
import { readCheckpoint, readRecovery, STORAGE_VERSION } from '../src/io/recovery.js';
import { toEditorConfig } from '../src/io/config.js';
import { initialSession, reduce, exportable } from '../src/application/session/reducer.js';

const meta = { version: STORAGE_VERSION, savedAt: Date.now(), enabled: true, revision: 1, verified: false };
const snapshot = (parameters = matrixDefaults(), bank = createDrafts()) => ({
  parameters, bank: bank.snapshot(), notice: undefined, lastValid: undefined, lastEditedField: undefined,
});
const clone = value => readCheckpoint(structuredClone(value));

test('all matrix drafts, protected dimensions and legal transitions survive structured storage', () => {
  const bank = createDrafts();
  let count = 0;
  for (const { config } of references()) {
    bank.remember(config);
    bank.protect(config);
    const saved = snapshot(config, bank);
    const restored = clone(saved);
    assert.deepEqual(restored, saved);
    const reopened = createDrafts();
    reopened.restore(restored.bank);
    for (const [field, values] of Object.entries({ ...AXES, oRingCount: ['none', 'one', 'two'] })) {
      if (!FIELDS.find(f => f.key === field).show(config)) continue;
      for (const value of values) {
        if (value === config[field] || (field === 'oRingCount' && value === 'none' && config.retention === 'rings')
          || choiceConflict(config, field, value)) continue;
        const before = createDrafts();
        before.restore(saved.bank);
        reopened.restore(restored.bank);
        const next = reopened.change(restored.parameters, field, value);
        assert.deepEqual(next, before.change(config, field, value));
        assert.deepEqual(clone(snapshot(next, reopened)).parameters, next);
        count++;
      }
    }
  }
  assert.equal(count, 691);
});

test('each historical example first migrates through the public reader, preserving its calculation', () => {
  const examples = readdirSync('examples', { recursive: true }).filter(name => name.endsWith('.json'));
  assert.ok(examples.length > 0);
  for (const file of examples) {
    const data = toEditorConfig(JSON.parse(readFileSync('examples/' + file)));
    const state = { ...snapshot(data.config), notice: data.notice };
    assert.deepEqual(clone(state), state, file);
  }
});

test('dimension errors, blank optional inputs and partial numbers remain distinct', () => {
  const base = matrixDefaults(), parameters = { ...base, lensRecess: NaN, height: -3, diameter: NaN };
  const draft = { ...snapshot(parameters), lastEditedField: 'height', lastValid: base };
  const copies = readRecovery(meta, structuredClone(draft), structuredClone(snapshot(base)));
  assert.deepEqual(copies.current, draft);
  assert.equal(copies.backup.parameters.lensRecess, null);
  assert.equal(copies.damaged, false);
  assert.equal(readRecovery(undefined).enabled, true);
});

test('corruption is isolated, unknown formats and incompatible records are never trusted', () => {
  const valid = snapshot();
  const invalid = [
    null, {}, { ...valid, lastEditedField: 'unknown' }, { ...valid, notice: { key: 'random' } },
    { ...valid, parameters: { ...valid.parameters, height: '7' } },
    { ...valid, parameters: { ...valid.parameters, mode: 'outer' } },
    { ...valid, parameters: { ...valid.parameters, height: Infinity } },
    { ...valid, parameters: { ...valid.parameters, mesh: new Float32Array(2) } },
    { ...valid, bank: { ...valid.bank, protectedSizes: new Set(['invalid']) } },
    { ...valid, bank: { ...valid.bank, positions: new Map([['external', valid.parameters]]) } },
    { ...valid, bank: { ...valid.bank, drafts: new Map([['wrong', valid.parameters]]) } },
  ];
  for (const corrupt of invalid) {
    const result = readRecovery(meta, corrupt, valid);
    assert.equal(result.damaged, true);
    assert.equal(result.current, undefined);
    assert.deepEqual(result.backup, valid);
    assert.deepEqual(readRecovery(meta, valid, corrupt).current, valid);
  }
  assert.throws(() => readRecovery({ ...meta, version: STORAGE_VERSION + 1 }), RangeError);
  assert.throws(() => readRecovery({ ...meta, revision: NaN }));
  assert.throws(() => readRecovery(undefined, valid));
});

test('restoring cancels old jobs and starts a fresh, locked timeline even for a validated design', () => {
  const state = reduce(initialSession(snapshot()), { type: 'begin' });
  const active = reduce(state, { type: 'generate', revision: state.revision });
  const next = snapshot({ ...matrixDefaults(), height: 7 });
  const restored = reduce(active, { type: 'restore', next });
  assert.equal(restored.present, next);
  assert.equal(restored.phase.status, 'pending');
  assert.equal(restored.history.past.length + restored.history.future.length, 0);
  assert.equal(exportable(restored, restored.revision), null);
  const stale = { type: 'ready', revision: active.revision, model: { kind: 'generate', revision: active.revision } };
  assert.equal(reduce(restored, stale), restored);
  const closed = reduce(restored, { type: 'close' });
  assert.equal(reduce(closed, { type: 'restore', next }), closed);
});
