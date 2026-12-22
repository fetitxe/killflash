import Module from 'manifold-3d';
import { AXES, matrixDefaults, resolveMatrix } from '../src/matrix.js';
import { serializeConfig, toEditorConfig } from '../src/config.js';
import { generateAssembly } from '../src/assembly.js';
import { verifyBundle, asFile } from './downloads.js';
import { test, expect, importFile, openApp } from './app.js';

let wasm;
test.beforeAll(async () => { wasm = await Module(); wasm.setup(); });

// Avoid recording the complete DOM and screenshots of 180 downloads per browser.
test.use({ trace: 'off' });
test('@exhaustive all 90 configurations reproduce the validated model and sample files', async ({ page }) => {
  test.setTimeout(20 * 60 * 1000);
  await openApp(page, '?view=svg');
  const combinations = Object.entries({ ...AXES, oRingCount: ['none', 'one', 'two'] })
    .reduce((rows, [key, choices]) => rows.flatMap(row => choices.map(value => ({ ...row, [key]: value }))), [{}]);
  let count = 0;
  for (const axes of combinations) {
    let resolved;
    try { resolved = resolveMatrix(axes); }
    catch (error) { if (error.code?.startsWith('error.')) continue; throw error; }
    await test.step(Object.values(axes).join('/'), async () => {
      const config = JSON.parse(JSON.stringify(serializeConfig(matrixDefaults(resolved))));
      await importFile(page, asFile(config));
      const model = generateAssembly(wasm, toEditorConfig(config).config);
      await verifyBundle(page, 'all', model.components, model.parameters);
      await verifyBundle(page, 'coupon', model.coupons, model.parameters);
      count++;
    });
  }
  expect(count).toBe(90);
});
