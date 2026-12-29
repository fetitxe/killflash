import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { generateAssembly } from '../src/assembly.js';
import { validateConfig, serializeConfig, toEditorConfig } from '../src/io/config.js';
import { matrixDefaults, createDrafts } from '../src/matrix.js';
import { summaryLines, packageNotes } from '../src/model-text.js';
import { encodeSTL } from '../src/io/stl.js';
import { rayX } from './ray.js';

const wasm = await Module(); wasm.setup();
const preset = axes => matrixDefaults({ retention: 'threaded', ...axes });
const near = (x, y, tol = 0.00002) => assert.ok(Math.abs(x - y) < tol, `${x} ≠ ${y}`);
const read = (part, male, z, angle) => {
  const hits = rayX(part, z, 0, angle);
  assert.equal(hits.length, 2, JSON.stringify({ z, angle, hits }));
  return hits[male ? 1 : 0];
};

for (const position of ['internal', 'external']) {
  for (const threadHand of ['right', 'left']) {
    test(`${position} ${threadHand}: measure pitch, lead, flats, flanks and roots on both final meshes`, () => {
      const male = position === 'internal', sign = threadHand === 'right' ? 1 : -1;
      const p = { ...preset({ position }), threadStarts: 2, threadHand, segments: 96 };
      const m = generateAssembly(wasm, p);
      const k = Math.cos(Math.PI / p.segments);
      const root = male ? 19.9 : 20.1 / k, tip = male ? 20.25 : 19.75 / k;
      const high = male ? tip : root, low = male ? root : tip;
      for (const part of [m.components[0], m.coupons[0]]) {
        const sample = (z, theta = 0) => read(part, male, z, theta);
        near(sample(-7), high);
        near(sample(-7 + 0.099), high);
        near(sample(-7 + 0.1 + 0.175 / Math.sqrt(3)), (low + high) / 2);
        near(sample(-6.5), low);
        near(sample(-6), high);
        near(sample(-7 + sign * .25, Math.PI / 4), high);
        near(sample(-7 - sign * .25, Math.PI / 4), low);
        near(sample(-7 + .5, Math.PI / 2), high);
        near(sample(-7 + .17 - sign / 96, -Math.PI / 96),
          (high + (low - high) * .07 / (.35 / Math.sqrt(3))) * k, .0003);
        near(sample(-0.4), root);
        near(sample(-14), root + (male ? -.4 : .4));
      }
      near(m.dimensions.thread.full, 11.6);
      near(m.dimensions.thread.turns, 5.8);
      assert.equal(m.coupons[0].bounds.max[2], 0);
      assert.equal(m.coupons[0].bounds.min[2], -14);
    });
  }
}

test('threaded tapered cartridge: roots, crests and minimum wall follow the cone in the part and coupon', () => {
  for (const position of ['internal', 'external']) {
    const p = preset({ position, shape: 'cone', construction: 'retainer' });
    const m = generateAssembly(wasm, p);
    const k = Math.cos(Math.PI / p.segments);
    for (const part of [m.components[0], m.coupons[0]]) {
      for (const z of [-3, -6.5, -10]) {
        const male = position === 'internal', [inner, outer] = rayX(part, z);
        const offset = Number.isInteger(z) ? 0.35 : 0;
        if (male) {
          const base = 19.9 + z / 14;
          near(outer, base + offset);
          near(inner, base * k - p.skirt);
        } else {
          const base = (19.1 - z / 14) / k;
          near(inner, base + (offset - .35) / k);
          near(outer * k, base + p.skirt);
        }
      }
    }
  }
});

test('complementary samples keep their clearance through screw motion, including the angular seam', () => {
  const steps = 96, cos = Math.cos(Math.PI / steps);
  const sample = (position, diameter) => generateAssembly(wasm, {
    ...preset({ position }), diameter, segments: steps, threadStarts: 2, clearance: .1,
  }).coupons[0];
  // The optic references differ by twice the depth. Each sample has half
  // of the pair's total diametral clearance relative to the nominal profile.
  const male = sample('internal', 40), female = sample('external', 40.7);
  for (const i of [-1, 0, 7, 18, 30, 48, 63, 90, 95]) {
    const theta = 2 * Math.PI * i / steps;
    for (const z of [-7.2, -6.94, -6.51]) {
      const a = read(male, true, z, theta);
      const b = read(female, false, z + .25, theta + Math.PI / 4);
      near(b * cos - a, .1);
    }
  }
});

test('a short thread reports partial turns and uses the radial envelope of the actual crests', () => {
  const p = { ...preset({}), mountLength: 2, threadRunout: .18, threadRelief: 1.1 };
  const m = generateAssembly(wasm, p);
  assert.ok(m.dimensions.thread.turns < 1);
  near(m.stats.diameter, 40.5);
  assert.match(summaryLines(m, 'es').join(' '), /menos de una vuelta/);
});

test('female thread limits the rear loading path, bearing face and optical opening', () => {
  const p = preset({ position: 'external', construction: 'visor' });
  const d = validateConfig(p);
  near(d.p.visorRimOuter, 39.3);
  assert.ok(d.cartridgeRadius < d.thread.minorA / 2);
  assert.throws(() => validateConfig({ ...p, frontFace: 'measured', visorRimOuter: 40 }), { code: 'error.frontSurface' });
  const body = preset({ position: 'external' });
  assert.throws(() => validateConfig({ ...body, openingMode: 'custom', opticalDiameter: 39.8 }), { code: 'error.opticalSkirt' });
  const narrow = { ...body, skirt: .2, chamferMode: 'custom', chamfer: .1 };
  near(validateConfig(narrow).p.skirt, .2);
});

test('thread ends before a stop and both stops must reach a continuous bearing face', () => {
  for (const position of ['internal', 'external']) {
    const male = position === 'internal';
    const p = preset({ position, stop: male ? 'flange' : 'shoulder' });
    const d = validateConfig(p);
    near(d.thread.end, -3);
    const model = generateAssembly(wasm, p);
    for (const part of [model.components[0], model.coupons[0]]) {
      near(read(part, male, -2.5), male ? 19.9 : 20.1 / d.cos);
      near(read(part, male, -1.5), male ? 19.9 + p.flangeWidth : d.p.stopOpening / (2 * d.cos));
    }
    const change = male ? { flangeWidth: .2 } : { shoulderSizing: 'custom', stopOpening: 39.4 };
    assert.throws(() => validateConfig({ ...p, ...change }), { code: male ? 'error.threadFlange' : 'error.threadShoulder' });
  }
});

test('reject impossible, contradictory or unresolved threads before meshing', () => {
  const p = preset({});
  for (const [attrs, code] of [
    [{ threadAngle: 180 }, 'threadProfile'], [{ threadPitch: .6 }, 'threadProfile'],
    [{ threadDepth: -1 }, 'positive'], [{ threadFlat: 0 }, 'positive'],
    [{ clearance: .7 }, 'threadPlay'], [{ threadHand: 'auto' }, 'choice'],
    [{ threadRunout: 7 }, 'threadSpan'], [{ threadRelief: 13 }, 'threadSpan'],
    [{ threadStarts: 1.5 }, 'threadStarts'], [{ threadStarts: 100 }, 'threadBudget'],
    [{ mountLength: 1000 }, 'threadBudget'], [{ threadFlat: 1e-10 }, 'threadResolution'],
    [{ shape: 'cone', diameterEnd: 42 }, 'threadTaper'],
    [{ oRingCount: 'one' }, 'matrixRings'],
  ]) assert.throws(() => validateConfig({ ...p, ...attrs }), { code: 'error.' + code });
  const recessed = preset({ construction: 'visor' });
  assert.throws(() => validateConfig({ ...recessed, threadRelief: 0 }), { code: 'error.threadLand' });
  for (const modify of [
    f => { delete f.thread; }, f => { delete f.thread.threadPitch; },
    f => { f.retention.interface = 'direct'; }, f => { f.retention.body = 'slotted'; f.retention.clamp = true; },
  ]) {
    const f = serializeConfig(p);
    modify(f);
    assert.throws(() => toEditorConfig(f), { code: 'error.invalidConfig' });
  }
});

test('thread drafts survive switching construction and retention without losing the flange length', () => {
  const drafts = createDrafts();
  const rings = matrixDefaults({ retention: 'rings' });
  const thread = drafts.change(rings, 'retention', 'threaded');
  const stopped = drafts.change(thread, 'stop', 'flange');
  assert.doesNotThrow(() => validateConfig(drafts.change(stopped, 'retention', 'rings')));
  const cart = drafts.change({ ...thread, threadPitch: .91 }, 'construction', 'visor');
  const direct = drafts.change(cart, 'retention', 'direct');
  assert.ok(!Object.hasOwn(serializeConfig(direct), 'thread'));
  near(drafts.change(direct, 'retention', 'threaded').threadPitch, .91);
});

test('v5 preserves non-default parameters, ES and EN share byte-identical threaded STL', () => {
  const p = { ...preset({ position: 'external', construction: 'visor', shape: 'cone' }),
    threadPitch: .75, threadFlat: .12, threadDepth: .3, threadStarts: 2, threadHand: 'left' };
  const m = generateAssembly(wasm, p);
  const f = serializeConfig(m.parameters);
  assert.equal(f.retention.interface, 'threaded');
  const copy = generateAssembly(wasm, toEditorConfig(JSON.parse(JSON.stringify(f))).config);
  for (const [lang, model] of [['es', m], ['en', copy]]) {
    const terms = lang === 'es' ? /Rosca hembra/ : /Female thread/;
    assert.match(summaryLines(model, lang).join(' '), terms);
    assert.match(packageNotes(model, 'probeta', lang), terms);
    assert.deepEqual(serializeConfig(model.parameters), f);
  }
  for (const key of ['components', 'coupons']) for (const [i, part] of copy[key].entries()) {
    const a = m[key][i];
    assert.deepEqual(new Uint8Array(encodeSTL(a.positions, a.indices)), new Uint8Array(encodeSTL(part.positions, part.indices)));
  }
});
