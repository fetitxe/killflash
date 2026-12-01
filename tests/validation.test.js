import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultsForMode, validateConfig } from '../src/config.js';
import { createSection } from '../src/geometry.js';
import { ParameterError } from '../src/validation.js';
import { FIELDS } from '../src/controls.js';

const config = (mode, changes) => ({ ...defaultsForMode(mode), ...changes });
function rejects(run, expected, message) {
  assert.throws(run, error => {
    assert.ok(error instanceof ParameterError);
    assert.match(error.message, message);
    assert.deepEqual(error.fields, expected);
    assert.ok(error.fields.every(key => FIELDS.some(f => f.key === key)), 'Every error target must be an actual form control');
    return true;
  });
}

test('invalid dimensions identify the editable field, including invalid resolution before derived geometry', () => {
  rejects(() => validateConfig(config('insert', { hexSize: NaN })), ['hexSize'], /Abertura/);
  rejects(() => validateConfig(config('insert', { diameter: NaN })), ['diameter'], /Diámetro/);
  rejects(() => validateConfig(config('outer', { segments: NaN })), ['segments'], /Resolución/);
});

test('coupled dimensions identify all relevant controls without changing the constraint', () => {
  rejects(() => validateConfig(config('outer', { mountLength: 0 })), ['mountLength'], /3 mm/);
  rejects(() => validateConfig(config('outer', { chamfer: 3, mountLength: 5 })), ['chamfer', 'mountLength'], /mitad/);
  rejects(() => validateConfig(config('outer', { chamfer: 1.5 })), ['chamfer', 'skirt'], /0,25 mm/);
});

test('optical constraints point to the optical opening and the dimensions it conflicts with', () => {
  rejects(() => validateConfig(config('insert', { opticalDiameter: 40 })), ['opticalDiameter', 'rim', 'diameter'], /marco/);
  rejects(() => validateConfig(config('outer', { shape: 'cone', diameter: 30, diameterEnd: 40, opticalDiameter: 32 })),
    ['opticalDiameter', 'skirt', 'diameter', 'diameterEnd'], /falda/);
});

test('sleeve errors distinguish intentional interference from axial support conflicts', () => {
  rejects(() => validateConfig(config('sleeve', { innerFit: -0.2 })), ['interference', 'innerFit', 'outerFit'], /Interferencia/);
  rejects(() => validateConfig(config('sleeve', { stop: 'shoulder', stopPosition: 2, stopOpening: 34 })),
    ['sleeveFrontGap', 'stopPosition'], /axialmente/);
});

test('slot and clamp errors identify their related dimensions', () => {
  rejects(() => validateConfig(config('slotted', { slotLength: 13 })), ['slotLength', 'bridge', 'mountLength'], /puente/);
  rejects(() => validateConfig(config('slotted', { clampPosition: 8 })),
    ['clampPosition', 'clampWidth', 'slotLength', 'slotWidth', 'chamfer'], /abrazadera/);
});

test('aperture limits retain field metadata in the geometry error sent from the worker', () => {
  const { gridInput } = validateConfig(config('insert', { diameter: 120, hexSize: 1.5 }));
  rejects(() => createSection(gridInput), ['hexSize', 'diameter', 'wall'], /2000 aberturas/);
});
