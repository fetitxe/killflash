import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { references } from '../scripts/reference.mjs';
import { generateAssembly } from '../src/assembly.js';
import { createTranslator, formatNumber } from '../src/i18n.js';
import { matrixDefaults, choiceConflict } from '../src/matrix.js';
import { defaultsForMode } from '../src/io/legacy.js';
import { validateConfig } from '../src/io/config.js';
import { createOpticalAudit, opticalInput } from '../src/optics.js';
import { encodeSTL } from '../src/io/stl.js';
import { formProjection } from '../src/ui/form.js';
import { threadGuide } from '../src/ui/measurements.js';
import { sectionDimensions } from '../src/ui/section.js';
import { couponDimensions, dimensionFor, sectionView } from '../src/ui/inspection.js';
import { planProjection, sceneProjection } from '../src/ui/scene.js';
import { summaryProjection } from '../src/ui/summary.js';
import { opticalProjection, opticalReport, curveProjection } from '../src/ui/optics.js';
import { workspaceProjection, revealDelta } from '../src/ui/workspace.js';

const wasm = await Module();
wasm.setup();
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-5, x + ' versus ' + y);
const languages = ['es', 'en'];
const axes = ['position', 'shape', 'construction', 'retention', 'stop'];

test('all 90 layouts preserve option availability, guide references and units in ES and EN', () => {
  let total = 0;
  for (const { id, config } of references()) {
    const input = Object.freeze({ ...config });
    const views = languages.map(language => formProjection(input, createTranslator(language)));
    const shape = view => view.groups.map(group => [group.title, group.visible,
      group.controls.map(({ field, text, choices, min }) => [field.key, !!text, text?.symbol, text?.unit,
        choices.map(c => [c.value, c.disabled]), min])]);
    assert.deepEqual(shape(views[0]), shape(views[1]), id);
    for (const view of views) {
      const fields = view.groups.flatMap(g => g.controls);
      for (const { field, text, choices } of fields) {
        assert.equal(!!text, field.show(input), id);
        if (!text || !axes.includes(field.key)) continue;
        for (const option of choices) {
          const conflict = field.key !== 'position' && option.value !== input[field.key] &&
            !!choiceConflict(input, field.key, option.value);
          assert.equal(option.disabled, conflict, id + '/' + field.key);
          assert.equal(!!option.title, conflict);
        }
      }
      const { details, data, planes } = view.guide;
      for (const mark of [...data.measurements, ...Object.values(details).flat()]) {
        assert.equal(mark.label, view.captions.get(mark.field));
        assert.ok(mark.symbol && mark.label.startsWith(mark.symbol + ' · '));
      }
      assert.equal(planes.valid, true);
      assert.equal(planes.first.diameter, input.diameter);
      assert.equal(planes.first.z, input.position === 'internal' ? planes.front.z : planes.rear.z);
      close(planes.front.z - planes.rear.z, input.mountLength);
      if (planes.stop) close(planes.stop.z, planes.front.z - input.stopPosition);
    }
    assert.deepEqual(views[0].guide.planes, views[1].guide.planes);
    assert.deepEqual(input, config);
    total++;
  }
  assert.equal(total, 90);
});

test('a v3 sleeve retains the explicit chamfer even though it has no sizing switch', () => {
  const legacy = defaultsForMode('sleeve');
  const auto = { ...matrixDefaults({ position: 'external', retention: 'sleeve' }), chamferMode: 'auto' };
  for (const [config, field] of [[legacy, 'chamfer'], [auto, 'chamferMode']]) {
    const model = generateAssembly(wasm, config);
    const { items } = sectionDimensions(model);
    const bevel = items.find(item => item.id === 'chamfer');
    assert.equal(bevel.field, field);
    close(bevel.value, model.parameters.chamfer);
    assert.ok(formProjection(config, createTranslator('es')).captions.has(field));
  }
});

test('incomplete measurements and degenerate thread flanks have no drawable profile', () => {
  const p = matrixDefaults({ retention: 'threaded' });
  assert.ok(threadGuide(p));
  for (const value of [0, NaN, 180]) assert.equal(threadGuide({ ...p, threadAngle: value }), null);
  assert.equal(threadGuide({ ...p, threadFlat: p.threadPitch }), null);
  assert.equal(threadGuide({ ...p, threadPitch: NaN }), null);
  const draft = { ...p, diameter: NaN };
  const form = formProjection(draft, createTranslator('es'));
  assert.ok(!form.guide.planes.valid && form.captions.has('diameter'));
  assert.throws(() => validateConfig(draft));
});

function zLimits(pieces) {
  let low = Infinity, high = -Infinity;
  for (const piece of pieces) {
    const file = new DataView(encodeSTL(piece.positions, piece.indices));
    for (let offset = 84; offset < file.byteLength; offset += 50) {
      for (const start of [20, 32, 44]) {
        const z = file.getFloat32(offset + start, true);
        low = Math.min(low, z);
        high = Math.max(high, z);
      }
    }
  }
  return [low, high];
}

test('section coordinates match STL extents, visible controls and fitting planes across the matrix', () => {
  let count = 0;
  for (const { id, config } of references()) {
    const model = generateAssembly(wasm, config);
    const { planes, items } = sectionDimensions(model);
    const total = items.find(item => item.id === 'total');
    const [low, high] = zLimits(model.components);
    close(total.from, low);
    close(total.to, high);
    const [coupon] = couponDimensions({ ...model, pieces: model.coupons }).items;
    const [bottom, top] = zLimits(model.coupons);
    close(coupon.from, bottom);
    close(coupon.to, top);
    for (const end of [planes.first, ...(config.shape === 'cone' ? [planes.last] : [])]) {
      const dim = dimensionFor(items, end.key);
      assert.equal(dim.field, end.key);
      close(dim.value, end.diameter);
      close(dim.at, end.z);
    }
    for (const language of languages) {
      const t = createTranslator(language);
      const view = formProjection(config, t);
      const summary = summaryProjection(model, (n, digits) => formatNumber(n, digits, language));
      assert.ok(t(summary.help));
      assert.deepEqual(summary.parts, model.components.map(part => part.id));
      for (const item of items) {
        assert.ok([item.from, item.to, item.at, item.value].every(Number.isFinite), id + ' ' + item.id);
        assert.ok(item.title ? t('inspect.' + item.title) : view.captions.get(item.field), id + ' ' + item.id);
        if (item.field && view.captions.has(item.field))
          assert.equal(dimensionFor(items, item.field).field, item.field);
        if (sectionView(config, item) === 'sector') assert.ok(model.components[0].sectorCut.length);
      }
    }
    count++;
  }
  assert.equal(count, 90);
});

test('SVG and WebGL preserve the same slots without moving vertices or sorting the model', () => {
  const model = generateAssembly(wasm, matrixDefaults({ position: 'external', construction: 'retainer', retention: 'sleeve' }));
  const pieces = Object.freeze([...model.components]);
  const input = { ...model, pieces };
  const opts = { body: false, cartridge: true, sleeve: true, retainer: false, separated: true };
  const { slots } = sceneProjection(input, opts);
  const plan = planProjection(input, opts);
  assert.deepEqual(plan.layers, slots.filter(x => x.visible));
  assert.ok(plan.layers.every(x => x.x > 0 && x.piece.positions === pieces[x.index].positions));
  const assembled = planProjection(input, { ...opts, body: true, separated: false });
  assert.ok(assembled.layers.every(x => x.x === 0));
  const heights = assembled.layers.map(x => x.piece.bounds.max[2]);
  assert.deepEqual(heights, heights.toSorted((a, b) => a - b));
});

test('the optical reading balances the measured areas and distinguishes the two denominators', () => {
  const model = generateAssembly(wasm, matrixDefaults({ position: 'external', construction: 'visor' }));
  const audit = createOpticalAudit(wasm, opticalInput(model));
  try {
    for (const angle of [0, 9, audit.cutoff]) {
      const result = audit.measure({ angle, azimuth: 37 });
      const { points } = curveProjection(audit.curve({ azimuth: 37 }), result);
      assert.equal(points.filter(p => p.angle === angle).length, 1);
      assert.ok(points.includes(result));
      for (const isolated of [true, false]) {
        const view = opticalProjection(result, isolated);
        close(view.clear + view.losses.reduce((n, loss) => n + loss.area, 0), result.aperture);
        assert.equal(view.reference, result.aperture);
        assert.equal(view.open, isolated ? result.cells : result.visible);
        assert.equal(view.clear, isolated ? result.angular : result.net);
        assert.equal(view.hidden, isolated ? result.gridHidden : result.hidden);
        for (const lang of languages) {
          const t = createTranslator(lang);
          const { rows } = opticalReport(result, isolated, t, String, (a, b) => String(a / b));
          const ratio = rows.find(row => row.label === t('opt.rimRatio'));
          if (isolated) assert.equal(ratio, undefined);
          else close(Number(ratio.value), result.net / result.rimArea);
          assert.ok(rows.every(row => !/NaN|Infinity/.test(row.value)));
        }
      }
    }
  } finally { audit.dispose(); }
});

test('an enlarged preview and a software keyboard leave the focused control reachable', () => {
  const layout = { mobile: true, height: 640, preview: 300, nav: 40, enlarged: false };
  assert.deepEqual(workspaceProjection(layout), { unpinned: false, canvasTabIndex: -1 });
  assert.deepEqual(workspaceProjection({ ...layout, height: 440, enlarged: true }), { unpinned: true, canvasTabIndex: 0 });
  const control = { top: 72.5, bottom: 112.5, height: 40 };
  assert.equal(revealDelta(80, 200, control), -8);
  assert.equal(revealDelta(60, 110, control), 3);
  assert.equal(revealDelta(80, 200, control, { top: 62, bottom: 117, height: 55 }), -18);
  assert.equal(revealDelta(80, 140, control, { top: 40, bottom: 117, height: 77 }), -8);
  assert.equal(revealDelta(80, 100, control), 0);
});
