import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { generateAssembly } from '../src/assembly.js';
import { matrixDefaults, resolveMatrix, AXES } from '../src/matrix.js';
import { validateConfig } from '../src/io/config.js';
import { detailFields, measurementPlanes } from '../src/measurement-guide.js';
import { fieldPresentation, measurementGuideData } from '../src/field-text.js';
import { FIELDS, groupsFor } from '../src/controls.js';
import { threadSection } from '../src/thread.js';
import { rayX } from './ray.js';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, a + ' ≠ ' + b);
const symbols = p => measurementGuideData(p).measurements.map(item => item.symbol);

test('each callout identifies a visible control in the correct group, in both languages', () => {
  const cases = Object.entries({ ...AXES, oRingCount: ['none', 'one', 'two'] })
    .reduce((all, [key, values]) => all.flatMap(row => values.map(value => ({ ...row, [key]: value }))), [{}]);
  const seen = new Set();
  for (const axes of cases) {
    let resolved;
    try { resolved = resolveMatrix(axes); }
    catch (e) { if (!e.code?.startsWith('error.')) throw e; continue; }
    for (const frontFace of ['flush', 'measured']) {
      const p = { ...matrixDefaults(resolved), frontFace };
      for (const lang of ['es', 'en']) {
        const main = measurementGuideData(p, lang).measurements;
        const items = [...main];
        for (const [group, keys] of Object.entries(detailFields(p))) {
          const fields = groupsFor(p).find(([name]) => name === group)[1];
          for (const key of keys) {
            const field = fields.find(f => f.key === key);
            assert.ok(field, group + '/' + key);
            items.push(fieldPresentation(field, p, lang));
          }
        }
        assert.equal(new Set(items.map(item => item.symbol)).size, items.length);
        for (const item of items) {
          const field = FIELDS.find(f => f.key === item.field);
          assert.ok(field.show(p), item.label);
          assert.equal(item.label, fieldPresentation(field, p, lang).label);
          assert.ok(item.label.startsWith(item.symbol + ' · '));
          seen.add(item.symbol);
        }
      }
    }
  }
  assert.deepEqual(seen, new Set('A A1 A2 B C L P R J J1 J2 d W T h F α'.split(' ')));
});

test('the rim-only insert has no axial span and a cylinder with a stop shows both L and P', () => {
  const p = matrixDefaults({ position: 'internal', retention: 'direct', construction: 'integral' });
  assert.deepEqual(symbols({ ...p, mountLength: 0 }), ['A']);
  assert.deepEqual(symbols({ ...p, mountLength: 12 }), ['A', 'L']);
  assert.deepEqual(symbols({ ...p, mountLength: 12, stop: 'flange' }), ['A', 'L', 'P']);
  for (const values of [{ diameter: NaN }, { mountLength: NaN }, { stop: 'flange', stopPosition: 12 }])
    assert.equal(measurementPlanes({ ...p, mountLength: 12, ...values }).valid, false);
});

test('sample the actual tapered wall at two depths measured from the stop', async () => {
  const wasm = await Module(); wasm.setup();
  for (const [position, retention] of [['internal', 'direct'], ['external', 'direct'], ['external', 'sleeve'], ['external', 'slotted']]) {
    const inside = position === 'internal';
    const preset = matrixDefaults({ position, shape: 'cone', retention, construction: 'integral', stop: inside ? 'flange' : 'shoulder' });
    const m = generateAssembly(wasm, { ...preset, diameter: 40, diameterEnd: 38, mountLength: 14, stopPosition: 2, lensRecess: 20 });
    const p = m.parameters, { rear, front, stop, lens } = measurementPlanes(p);
    assert.deepEqual([rear.diameter, front.diameter], inside ? [38, 40] : [40, 38]);
    assert.deepEqual([stop.z, stop.span, lens.datum, lens.z], [-2, 12, -2, -22]);
    close(stop.diameter, inside ? 40 - 2 / 7 : 38 + 2 / 7);
    close(m.dimensions.lens.gridGap, -lens.z);
    const sleeve = retention === 'sleeve';
    const piece = m.components.find(c => c.id === (sleeve ? 'sleeve' : 'body'));
    for (const depth of [3.25, 8.5]) {
      const z = stop.z - depth;
      const nominal = stop.diameter + (rear.diameter - stop.diameter) * depth / stop.span;
      // Along a polygon vertex, between slots. Exterior fit diameters are across flats.
      const hits = rayX(piece, z, 0, Math.PI / 12);
      if (inside) close(2 * hits.at(-1), nominal - p.clearance);
      else close(2 * hits[0] * Math.cos(Math.PI / p.segments), nominal + (sleeve ? p.innerFit : p.clearance));
    }
  }
});

test('the threaded face uses the minor diameter unless a narrower flat is measured', () => {
  const input = matrixDefaults({ position: 'external', shape: 'cone', retention: 'threaded', construction: 'visor' });
  const d = validateConfig({ ...input, frontFace: 'flush' });
  const p = d.p, limit = p.diameterEnd - 2 * p.threadDepth;
  const { flank, lowFlat } = threadSection(p);
  close(lowFlat + 2 * flank + p.threadFlat, p.threadPitch);
  close(lowFlat, d.thread.lowFlat);
  close(measurementPlanes(p).face.outer, limit);
  assert.deepEqual(symbols(p), ['A1', 'A2', 'L', 'C']);
  const measured = { ...p, frontFace: 'measured', visorRimOuter: limit - 0.1 };
  close(measurementPlanes(measured).face.outer, limit - 0.1);
  assert.deepEqual(symbols(measured), ['A1', 'A2', 'L', 'B', 'C']);
  assert.equal(measurementPlanes({ ...measured, visorRimOuter: limit + 0.1 }).face.valid, false);
});

test('R starts at the selected bearing plane and an unknown lens stays unknown', () => {
  for (const position of ['internal', 'external']) for (const construction of ['retainer', 'visor']) {
    const p = matrixDefaults({ position, construction, retention: 'direct' });
    const datum = position === 'internal' && construction === 'visor' ? -p.mountLength : 0;
    assert.deepEqual(measurementPlanes({ ...p, lensRecess: null }).lens, { datum, z: null });
    const d = validateConfig({ ...p, lensRecess: 30 });
    const lens = measurementPlanes(d.p).lens;
    close(lens.z, datum - 30);
    close(lens.z, -d.p.lensDistance);
  }
});
