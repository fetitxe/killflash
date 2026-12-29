import { readFile } from 'node:fs/promises';
import { test, expect, openApp, ready, accessibility, fits, importFile } from './app.js';
import { download } from './downloads.js';
import { references } from '../scripts/reference.mjs';
import { serializeConfig, validateConfig } from '../src/io/config.js';

const entries = page => page.locator('#library article');
const action = (page, key) => entries(page).first().locator('[data-action=' + key + ']');
const close = page => page.locator('#library-close').click();
const answer = (page, value) => page.once('dialog', dialog => dialog.accept(value));
async function show(page) {
  await page.locator('#open-library').click();
  await expect(page.locator('#library-content')).toBeVisible();
}
async function save(page, name) {
  await page.locator('#design-name').fill(name);
  await page.locator('#save-design').click();
  await expect(page.locator('#library-status')).toContainText(name);
}
async function json(page, button) {
  const started = page.waitForEvent('download');
  await button.click();
  const file = await started;
  const data = JSON.parse(await readFile(await file.path(), 'utf8'));
  await file.delete();
  return data;
}
const load = (page, data) => page.locator('#library-file').setInputFiles({
  name: 'copy.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
});
const backup = page => json(page, page.locator('#library-backup'));

test('@smoke library saves the whole model, survives reload and opens through validated history', async ({ page }) => {
  await openApp(page);
  await importFile(page, 'examples/v5/captured.json');
  const body = await download(page, 'body'), part = await download(page, 'cartridge');
  const config = JSON.parse((await download(page, 'config')).data);
  await page.locator('#preview-kind').selectOption('coupon');
  await show(page);
  await save(page, 'Visor 1');
  const image = page.locator('#library img');
  await expect(image).toHaveAttribute('src', /^data:image\/png/);
  const src = await image.getAttribute('src');
  expect(await json(page, action(page, 'download'))).toEqual(config);
  await close(page);
  await page.locator('#height').fill('11');
  await ready(page);
  await show(page);
  await save(page, 'Visor 2');
  await expect(entries(page)).toHaveCount(2);
  await close(page);
  await page.reload();
  await ready(page);
  await expect(page.locator('#resume-work')).toBeVisible();
  await show(page);
  await page.locator('#library-search').fill('sOr 1');
  await expect(entries(page)).toHaveCount(1);
  await expect(image).toHaveAttribute('src', src);
  expect(await action(page, 'open').evaluate(button => {
    button.click();
    return !document.querySelector('[data-export]:enabled');
  })).toBe(true);
  await ready(page);
  expect((await download(page, 'body')).data.equals(body.data)).toBe(true);
  expect((await download(page, 'cartridge')).data.equals(part.data)).toBe(true);
  await page.locator('#undo').click();
  await ready(page);
  await expect(page.locator('#stat-cells')).toHaveText('121');
});

test('mobile library names, conflicts, search, mount filters, updates and independent autosave', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await openApp(page, '?view=svg');
  await page.locator('#height').fill('9');
  await ready(page);
  await show(page);
  await save(page, 'Prueba');
  await expect(page.locator('#save-design')).toBeVisible();
  expect(await page.locator('#library button:visible').evaluateAll(nodes =>
    nodes.filter(node => node.scrollWidth > node.clientWidth + 1).map(node => node.id))).toEqual([]);
  await fits(page);
  await accessibility(page);
  const preview = await entries(page).locator('img').getAttribute('src');
  await page.locator('#design-name').fill('prueba');
  await page.locator('#save-design').click();
  await expect(page.locator('#library-status')).toContainText('ya existe');
  answer(page, 'B');
  await action(page, 'duplicate').click();
  await expect(entries(page)).toHaveCount(2);
  await page.locator('#library-sort').selectOption('alpha');
  await expect(entries(page).first().locator('h3')).toHaveText('B');
  answer(page, '<Visor>');
  await action(page, 'rename').click();
  await expect(entries(page).first().locator('h3')).toHaveText('<Visor>');
  await page.locator('#library-mount').selectOption('position/external');
  await expect(entries(page)).toHaveCount(0);
  await page.locator('#library-mount').selectOption('position/internal');
  answer(page);
  await action(page, 'delete').click();
  await expect(entries(page)).toHaveCount(1);
  await close(page);
  await page.locator('#height').fill('14');
  await ready(page);
  await show(page);
  answer(page);
  await page.locator('#update-design').click();
  await expect(page.locator('#library-status')).toContainText('guardado');
  await expect(entries(page).locator('img')).toHaveAttribute('src', /^data:image/);
  expect(await entries(page).locator('img').getAttribute('src')).not.toBe(preview);
  await close(page);
  await page.locator('#local-work summary').click();
  answer(page);
  await page.locator('#clear-work').click();
  await page.locator('#height').fill('-1');
  await show(page);
  await expect(page.locator('#save-design')).toBeDisabled();
  await expect(page.locator('#update-design')).toBeDisabled();
  await expect(entries(page)).toHaveCount(1);
  expect(await page.locator('#library').evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('#open-library')).toBeFocused();
});

test('ES backup to EN, selective restore, conflicts and legacy normalization', async ({ page }) => {
  await openApp(page, '?view=svg');
  await show(page);
  await save(page, 'One');
  await save(page, 'Two');
  const file = await backup(page);
  expect(file.designs).toHaveLength(2);
  expect(file.designs[0].config.schemaVersion).toBe(5);
  expect(file.designs[0]).not.toHaveProperty('token');
  for (let i = 1; i >= 0; i--) {
    answer(page);
    await action(page, 'delete').click();
    await expect(entries(page)).toHaveCount(i);
  }
  await close(page);
  await page.goto('./?view=svg');
  await ready(page);
  await show(page);
  await expect(page.locator('#library-title')).toHaveText('My designs');
  await load(page, file);
  const selects = page.locator('#restore-list select'), apply = page.locator('#restore-selection');
  await selects.last().selectOption('skip');
  await apply.click();
  await expect(entries(page)).toHaveCount(1);
  await expect(entries(page).locator('img')).toHaveAttribute('src', /^data:image\/png/);
  await load(page, file);
  await expect(selects.first()).toHaveValue('skip');
  await selects.first().selectOption('copy');
  await selects.last().selectOption('skip');
  await apply.click();
  await expect(entries(page)).toHaveCount(2);
  await load(page, { ...file, version: 9 });
  await expect(page.locator('#library-status')).toContainText('Unsupported');
  await load(page, { ...file, designs: [...file.designs, {}] });
  await expect(page.locator('#library-status')).toContainText('Nothing was imported');
  await load(page, { height: 7, diameter: 40, wall: 0.6, rim: 1.2, hexSize: 3 });
  await apply.click();
  await expect(entries(page)).toHaveCount(3);
  const result = await backup(page);
  expect(result.designs.every(d => d.config.schemaVersion === 5)).toBe(true);
  expect(result.designs.some(d => d.name === 'copy')).toBe(true);
  const replacement = structuredClone(result.designs[0]);
  replacement.config.grid.height = 9;
  await load(page, { ...result, designs: [replacement] });
  await selects.first().selectOption('replace');
  await apply.click();
  await expect(page.locator('#library-status')).toContainText('Designs imported');
  const { designs } = await backup(page);
  expect(designs).toHaveLength(3);
  expect(designs.find(d => d.id === replacement.id).config.grid.height).toBe(9);
});

test('@exhaustive library rebuilds every mount, handles cancellation and restores public JSON', async ({ page }) => {
  test.setTimeout(600000);
  const designs = [...references()].map(({ id, config }, i) => ({
    id: String(i).padStart(32, '0'), name: id, createdAt: 1, updatedAt: 2,
    config: serializeConfig(validateConfig(config).p),
  }));
  const data = JSON.parse(JSON.stringify({ format: 'killflash-library', version: 1, designs }));
  await openApp(page, '?view=svg');
  await show(page);
  await load(page, data);
  const apply = page.locator('#restore-selection');
  await apply.click();
  await expect(page.locator('#library-status')).toContainText('Validando');
  await page.locator('#cancel-restore').click();
  await expect(apply).toBeEnabled();
  await close(page);
  await show(page);
  await expect(entries(page)).toHaveCount(0);
  await load(page, data);
  await apply.click();
  await expect(entries(page)).toHaveCount(90, { timeout: 500000 });
  await expect(entries(page).last().locator('img')).toBeAttached();
  await entries(page).last().scrollIntoViewIfNeeded();
  await expect(entries(page).last().locator('img')).toHaveAttribute('src', /^data:image\/png/);
  const result = await backup(page);
  expect(result).toEqual(data);
  await close(page);
  await expect(page.locator('#undo')).toBeDisabled();
  await ready(page);
});

test('two tabs cannot overwrite a stale design, even after reopening the panel', async ({ page, context }) => {
  await openApp(page, '?view=svg');
  await show(page);
  await save(page, 'Original');
  const tab = await context.newPage();
  await openApp(tab, '?view=svg');
  await show(tab);
  answer(tab, 'Renamed');
  await action(tab, 'rename').click();
  await expect(entries(tab).locator('h3')).toHaveText('Renamed');
  answer(page);
  await page.locator('#update-design').click();
  await expect(page.locator('#library-status')).toContainText('ha cambiado');
  await expect(entries(page).locator('h3')).toHaveText('Renamed');
  await close(page);
  await show(page);
  await expect(page.locator('#update-design')).toBeHidden();
  await tab.close();
});

test('quota failure rolls back entries and previews, failed import leaves the editor intact', async ({ page }) => {
  await openApp(page, '?view=svg');
  await show(page);
  await save(page, 'Original');
  const file = await backup(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'thumbnails') throw new DOMException('Full', 'QuotaExceededError');
      return put.apply(this, args);
    };
  });
  await load(page, file);
  await page.locator('#restore-list select').selectOption('copy');
  await page.locator('#restore-selection').click();
  await expect(page.locator('#library-status')).toContainText('espacio');
  await close(page);
  await show(page);
  expect(await backup(page)).toEqual(file);
  await close(page);
  await ready(page);
});

test('damaged records are isolated and a disabled canvas does not block saving', async ({ page }) => {
  await openApp(page, '?view=svg');
  await page.evaluate(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await show(page);
  await save(page, 'Readable');
  await close(page);
  await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('killflash.library');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(['designs'], 'readwrite');
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = () => reject(tx.error);
      tx.objectStore('designs').put({ id: 'legacy', version: 123 });
    };
  }));
  await show(page);
  await expect(page.locator('#library-status')).toContainText('ilegibles');
  const result = await backup(page);
  expect(result.designs.map(d => d.name)).toEqual(['Readable']);
  await action(page, 'open').click();
  await ready(page);
});

test('blocked library does not disable editing or downloads', async ({ page }) => {
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name, ...args) {
      if (name === 'killflash.library') throw new DOMException('Denied', 'SecurityError');
      return open.call(this, name, ...args);
    };
  });
  await openApp(page, '?view=svg');
  await page.locator('#open-library').click();
  await expect(page.locator('#library-status')).toContainText('no disponible');
  await close(page);
  await ready(page);
});
