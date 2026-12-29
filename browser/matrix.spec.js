import Module from 'manifold-3d';
import { references } from '../scripts/reference.mjs';
import { serializeConfig, toEditorConfig } from '../src/io/config.js';
import { generateAssembly } from '../src/assembly.js';
import { verifyBundle, asFile } from './downloads.js';
import { test, expect, importFile, openApp, ready } from './app.js';

let wasm;
test.beforeAll(async () => { wasm = await Module(); wasm.setup(); });

// Avoid recording the complete DOM and screenshots of 180 downloads per browser.
test.use({ trace: 'off' });
test('@exhaustive all 90 configurations reproduce the validated model and sample files', async ({ page }) => {
  test.setTimeout(20 * 60 * 1000);
  await openApp(page, '?view=svg');
  let count = 0;
  for (const { id, config: parameters } of references()) {
    await test.step(id, async () => {
      const config = JSON.parse(JSON.stringify(serializeConfig(parameters)));
      await importFile(page, asFile(config));
      await expect(page.locator('#local-work')).toHaveAttribute('data-state', 'saved');
      await page.reload();
      await ready(page);
      await expect(page.locator('#work-warning')).toBeHidden();
      await page.locator('#resume-work').click();
      await ready(page);
      const model = generateAssembly(wasm, toEditorConfig(config).config);
      await verifyBundle(page, 'all', model.components, model.parameters);
      await verifyBundle(page, 'coupon', model.coupons, model.parameters);
      count++;
    });
  }
  expect(count).toBe(90);
});
