import { readFile } from 'node:fs/promises';
import Module from 'manifold-3d';
import { matrixDefaults } from '../src/matrix.js';
import { serializeConfig, toEditorConfig } from '../src/config.js';
import { generateAssembly } from '../src/assembly.js';
import { download, checkSTL, verifyBundle, asFile } from './downloads.js';
import { test, expect, importFile, openApp, ready, visibleFocus } from './app.js';

let wasm;
test.beforeAll(async () => { wasm = await Module(); wasm.setup(); });

test('@smoke new dimensions reach the downloaded STL after an invalid edit', async ({ page }) => {
  await openApp(page);
  const field = page.locator('#height');
  await field.fill('0');
  await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#stat-height')).toHaveText('—');
  await field.fill('11');
  await ready(page);
  const model = generateAssembly(wasm, { ...matrixDefaults(), height: 11 });
  checkSTL((await download(page, 'body')).data, model.components[0]);
  await verifyBundle(page, 'coupon', model.coupons, model.parameters);
});

test('all components, assemblies, samples and reimport keep their nominal coordinates in ES and EN', async ({ page }) => {
  await openApp(page);
  const path = 'examples/v5/cartridge-sleeve-retainer.json';
  await importFile(page, path);
  const model = generateAssembly(wasm, toEditorConfig(JSON.parse(await readFile(path))).config);
  expect(model.components).toHaveLength(4);
  await page.locator('#separated').check();
  await page.locator('#show-body').uncheck();
  for (const language of ['es', 'en']) {
    await page.locator('#language').selectOption(language);
    for (const piece of model.components) {
      const file = await download(page, piece.id);
      expect(file.name).toBe('killflash_v5_sleeve_retainer_completo_mm_' + piece.id + '.stl');
      checkSTL(file.data, piece);
    }
    await verifyBundle(page, 'all', model.components, model.parameters);
    await verifyBundle(page, 'coupon', model.coupons, model.parameters);
    const config = await download(page, 'config');
    expect(JSON.parse(config.data)).toEqual(JSON.parse(JSON.stringify(serializeConfig(model.parameters))));
    await importFile(page, asFile(JSON.parse(config.data)));
  }
  await importFile(page, 'examples/v4/insert.json');
  expect(JSON.parse((await download(page, 'config')).data).schemaVersion).toBe(5);
});

test('a malformed import locks downloads and a verified correction restores them', async ({ page }) => {
  await openApp(page);
  await page.locator('#import-config').setInputFiles(asFile({ schemaVersion: 999 }));
  await expect(page.locator('#status')).toHaveAttribute('role', 'alert');
  await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
  const p = { ...matrixDefaults({ position: 'external', retention: 'slotted' }), slotSizing: 'custom', slotLength: 10 };
  await importFile(page, asFile(serializeConfig(p)));
  const field = page.locator('#bridge');
  if (!await field.isVisible()) await page.locator('details:has(#bridge) > summary').click();
  await field.fill('5');
  await field.press('Enter');
  const choices = page.locator('#comparison .corrections button');
  await expect(choices.first()).toBeVisible();
  await expect(page.locator('.corrections[aria-live="polite"]:visible')).toHaveCount(1);
  await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
  await choices.first().press('Enter');
  await ready(page);
  await visibleFocus(page);
  const config = JSON.parse((await download(page, 'config')).data);
  const corrected = generateAssembly(wasm, toEditorConfig(config).config);
  checkSTL((await download(page, 'body')).data, corrected.components[0]);
});
