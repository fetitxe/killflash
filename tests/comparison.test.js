import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { generateAssembly } from '../src/assembly.js';
import { matrixDefaults } from '../src/matrix.js';
import { createTranslator } from '../src/i18n.js';
import { createOpticalAudit, opticalInput } from '../src/optics.js';
import { describeDesign, describeOptics, compareRows, sharedFrame } from '../src/ui/comparison.js';
import { generateSaved } from '../src/library-import.js';
import { serializeConfig } from '../src/io/config.js';

const wasm = await Module();
wasm.setup();
const t = createTranslator('es');
const design = (config = {}, edits = {}) => generateAssembly(wasm, { ...matrixDefaults(config), ...edits });
const a = design(), b = design({}, { height: 4 });
const compare = (left,right) => compareRows(describeDesign(left,t), describeDesign(right,t));
const find = (rows,id) => rows.find(r => r.id === id);
const close = (x,y) => assert.ok(Math.abs(x-y) < 1e-4, x + ' vs ' + y);
function project(model, angle) {
  const audit = createOpticalAudit(wasm, opticalInput(model));
  try { return audit.measure({ angle, azimuth: 0 }, true, true); }
  finally { audit.dispose(); }
}

test('self comparison, language invariance, swap and zero denominators', () => {
  const es = describeDesign(a,t), en = describeDesign(a,createTranslator('en'));
  assert.ok(compareRows(es,en).every(r => !r.changed));
  const ab = compare(a,b), ba = compare(b,a);
  for (const row of ab) {
    if (row.delta !== null) assert.equal(row.delta + find(ba,row.id).delta, 0);
  }
  assert.equal(find(ab,'total').relative, -50);
  assert.equal(find(ba,'total').relative, 100);
  assert.equal(find(ab,'cells').changed, false);
  assert.equal(find(ab,'input.rotation.field.rotation').relative, null);
  const x = es[0];
  const incompatible = compareRows([x],[{ ...x, unit:'°' }]);
  assert.equal(incompatible.length, 2);
  assert.ok(incompatible.every(r => r.changed && r.delta === null && r.relative === null));
});

test('measurements distinguish bore, outside fit, body, sleeve and cartridge volumes', () => {
  const external = design({ position: 'external', construction: 'visor', retention: 'sleeve' });
  const rows = compare(a,external);
  for (const id of ['dim.insertFit','dim.outerFit','dim.cart','volume.sleeve','volume.cartridge','sleeveInnerEntrance']) {
    assert.equal(find(rows,id).changed,true,id);
    assert.equal(find(rows,id).delta,null,id);
  }
  const diameters = rows.filter(r => r.id.startsWith('input.diameter.'));
  assert.equal(diameters.length,2);
  assert.ok(diameters.every(r => r.delta === null));
  close(find(rows,'volume').right.value, external.components.reduce((v,p) => v + p.volume, 0) / 1000);
  close(find(rows,'dim.play').right.value, external.parameters.cartridgeClearance / 2);
  assert.equal(find(rows,'parts').delta,2);
});

test('front and optic alignment preserve common scale without moving source vertices', () => {
  const outer = { position: 'external' };
  const models = [design(outer),design({ ...outer,stop:'shoulder' }, {height:4})];
  const before = models.map(m => m.components[0].positions.slice());
  const front = sharedFrame(models,false), fit = sharedFrame(models,true);
  assert.equal(fit.available,true);
  close(front.offsets[0] + models[0].stats.maxZ, front.offsets[1] + models[1].stats.maxZ);
  close(fit.offsets[0], fit.offsets[1] - models[1].parameters.stopPosition);
  assert.equal(sharedFrame([a,b],true).available,false);
  models.forEach((m,i) => assert.deepEqual(m.components[0].positions,before[i]));
});

test('shared angular projection uses the measured areas and percentage points', () => {
  const [one,two] = [a,b].map(m => describeOptics(project(m,10),t,m));
  const rows = compareRows(one,two);
  close(find(rows,'opt.net.mm²').left.value,325.20141);
  close(find(rows,'opt.net.mm²').right.value,535.56692);
  close(find(rows,'opt.net.%').delta,19.15767);
  assert.equal(find(rows,'opt.net.%').relative,null);
  assert.ok(compareRows(one,one).every(r => !r.changed));
  const wide = design({}, {diameter: 50});
  const result = project(wide,10);
  const other = compareRows(one, describeOptics(result,t,wide));
  assert.ok(find(other,'compare.ref.mm²').delta > 0);
  close(find(other,'opt.net.%').right.value, 100 * result.net / result.aperture);
  close(find(other,'compare.loss.mm²').right.value, result.angular - result.net);
});

test('zero incremental shadow differs from an absent part or unknown optic rim', () => {
  const cart = design({ position:'external', construction:'visor' });
  const rows = compareRows(...[a,cart].map(m => describeOptics(project(m,0),t,m)));
  assert.equal(find(rows,'opt.body.mm²').left.value,0);
  assert.equal(find(rows,'opt.cartridge.mm²').left,undefined);
  assert.equal(find(rows,'opt.cartridge.mm²').right.value,0);
  assert.equal(find(rows,'opt.rim.mm²').left,undefined);
  assert.ok(find(rows,'opt.rim.mm²').right.value >= 0);
});

test('superseded library generation cannot publish a late model', async () => {
  const controller = new AbortController();
  const saved = { name:'A', config:serializeConfig(a.parameters) };
  let reply;
  const slot = { run: (_,done) => { reply = done; } };
  const pending = generateSaved(slot,saved,controller.signal);
  controller.abort();
  reply({ ok:true,...a });
  await assert.rejects(pending, {name:'AbortError'});
  assert.throws(() => generateSaved(slot,saved,controller.signal), {name:'AbortError'});
});
