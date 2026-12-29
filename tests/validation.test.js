import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultsForMode } from '../src/io/legacy.js';
import { validateConfig } from '../src/io/config.js';
import { createSection } from '../src/geometry.js';
import { ParameterError } from '../src/domain/resolution/validation.js';
import { FIELDS } from '../src/controls.js';

const config = (mode, changes) => ({ ...defaultsForMode(mode), ...changes });
function rejects(run, expected, code) {
  assert.throws(run, error => {
    assert.ok(error instanceof ParameterError);
    assert.equal(error.code, code);
    assert.deepEqual(error.fields, expected);
    assert.ok(error.fields.every(key => FIELDS.some(f => f.key === key)), 'Every error target must be an actual form control');
    return true;
  });
}

test('invalid dimensions identify the editable field, including invalid resolution before derived geometry', () => {
  rejects(() => validateConfig(config('insert', { hexSize: NaN })), ['hexSize'], 'error.numeric');
  rejects(() => validateConfig(config('insert', { diameter: NaN })), ['diameter'], 'error.numeric');
  rejects(() => validateConfig(config('outer', { segments: NaN })), ['segments'], 'error.segments');
});

test('coupled dimensions identify all relevant controls without changing the constraint', () => {
  rejects(() => validateConfig(config('outer', { mountLength: 0 })), ['mountLength'], 'error.exteriorLength');
  rejects(() => validateConfig(config('outer', { chamfer: 3, mountLength: 3 })), ['chamfer', 'mountLength'], 'error.chamferLength');
  rejects(() => validateConfig(config('outer', { chamfer: 1.6 })), ['chamfer', 'skirt'], 'error.chamferWall');
});

test('optical constraints point to the optical opening and the dimensions it conflicts with', () => {
  rejects(() => validateConfig(config('insert', { opticalDiameter: 40 })), ['opticalDiameter', 'rim', 'diameter'], 'error.opticalFrame');
  rejects(() => validateConfig(config('outer', { shape: 'cone', diameter: 30, diameterEnd: 40, opticalDiameter: 32 })),
    ['opticalDiameter', 'skirt', 'diameter', 'diameterEnd'], 'error.opticalSkirt');
});

test('sleeve errors distinguish intentional interference from axial support conflicts', () => {
  rejects(() => validateConfig(config('sleeve', { innerFit: -0.2 })), ['interference', 'innerFit', 'outerFit'], 'error.interferenceRequired');
  rejects(() => validateConfig(config('sleeve', { stop: 'shoulder', stopPosition: 2, stopOpening: 34 })),
    ['sleeveFrontGap', 'stopPosition'], 'error.shoulderSleeve');
});

test('slot and clamp errors identify their related dimensions', () => {
  rejects(() => validateConfig(config('slotted', { slotLength: 13 })), ['slotLength', 'bridge', 'mountLength'], 'error.slotBridge');
  rejects(() => validateConfig(config('slotted', { clampPosition: 8 })),
    ['clampPosition', 'clampWidth', 'slotLength', 'slotWidth', 'chamfer'], 'error.clampZone');
});

test('aperture limits retain field metadata in the geometry error sent from the worker', () => {
  const { gridInput } = validateConfig(config('insert', { diameter: 120, hexSize: 1.5 }));
  rejects(() => createSection(gridInput), ['hexSize', 'diameter', 'wall'], 'error.cellsLimit');
});
