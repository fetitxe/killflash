import { test, expect, openApp, importFile, ready, fits, accessibility } from './app.js';
import { download } from './downloads.js';

const start = page => openApp(page, '?view=svg');
const saved = page => expect(page.locator('#local-work')).toHaveAttribute('data-state', 'saved');
const accept = page => page.once('dialog', dialog => dialog.accept());
async function resume(page, button = 'resume-work') {
  await expect(page.locator('#' + button)).toBeVisible();
  expect(await page.locator('#' + button).evaluate(node => {
    node.click();
    return !document.querySelector('[data-export]:enabled');
  })).toBe(true);
  await expect(page.locator('#undo')).toBeDisabled();
  await expect(page.locator('#redo')).toBeDisabled();
}

test('returning to a design restores independent surfaces, ES/EN and exact files', async ({ page }) => {
  await start(page);
  await page.locator('#height').fill('9.123456');
  await importFile(page, 'examples/v5/captured.json');
  await saved(page);
  const files = [];
  for (const id of ['body', 'cartridge', 'config']) files.push(await download(page, id));
  await page.reload();
  await ready(page);
  await expect(page.locator('#height')).toHaveValue('8');
  await page.locator('#language a[lang="en"]').click();
  await expect(page.locator('#resume-work')).toHaveText('Resume design');
  await page.setViewportSize({ width: 320, height: 680 });
  await fits(page);
  await page.locator('#local-work summary').click();
  await fits(page);
  await accessibility(page);
  await resume(page);
  await ready(page);
  for (const [i, id] of ['body', 'cartridge', 'config'].entries())
    expect((await download(page, id)).data.equals(files[i].data)).toBe(true);
  await page.locator('[name="position"][value="internal"]').click();
  await expect(page.locator('#height')).toHaveValue('9.123456');
});

test('@smoke restore incomplete input and recover the last validated solid without stale exports', async ({ page }) => {
  await start(page);
  const height = page.locator('#height');
  await height.fill('9');
  await ready(page);
  await saved(page);
  const body = await download(page, 'body');
  await height.fill('');
  await saved(page);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.reload();
  await ready(page);
  await expect(page.locator('#resume-work')).toBeInViewport();
  await expect(page.locator('#resume-valid')).toBeVisible();
  await resume(page);
  await expect(height).toHaveValue('');
  await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
  await page.locator('#local-work summary').click();
  accept(page);
  await resume(page, 'restore-valid');
  await ready(page);
  await expect(height).toHaveValue('9');
  expect((await download(page, 'body')).data.equals(body.data)).toBe(true);
});

test('close with the worker still computing, then recover the pending revision', async ({ page, context }) => {
  const other = await context.newPage();
  await start(other);
  await other.evaluate(() => {
    Worker.prototype.postMessage = () => { document.body.dataset.held = 'yes'; };
  });
  await other.locator('#height').fill('12');
  await expect(other.locator('body')).toHaveAttribute('data-held', 'yes');
  await saved(other);
  await expect(other.locator('#download')).toBeDisabled();
  await other.close();
  await start(page);
  await expect(page.locator('#resume-valid')).toBeVisible();
  await resume(page);
  await ready(page);
  await expect(page.locator('#height')).toHaveValue('12');
});

test('new work, skipped recovery, deletion and disabling persist without clearing the open editor', async ({ page }) => {
  await start(page);
  await page.locator('#height').fill('10');
  await ready(page);
  await saved(page);
  await page.reload();
  await ready(page);
  await page.locator('#new-work').click();
  await expect(page.locator('#height')).toHaveValue('8');
  await page.reload();
  await ready(page);
  await page.locator('#height').fill('11');
  await expect(page.locator('#work-warning')).toContainText('pausa');
  await page.reload();
  await ready(page);
  await resume(page);
  await expect(page.locator('#height')).toHaveValue('10');
  await ready(page);
  await saved(page);
  await page.locator('#local-work summary').click();
  accept(page);
  await page.locator('#clear-work').click();
  await expect(page.locator('#local-work')).toHaveAttribute('data-state', 'title');
  await expect(page.locator('#height')).toHaveValue('10');
  await page.reload();
  await ready(page);
  await expect(page.locator('#work-offer')).toBeHidden();
  await page.locator('#local-work summary').click();
  await page.locator('#autosave').uncheck();
  await page.locator('#height').fill('11');
  await ready(page);
  await page.reload();
  await ready(page);
  await expect(page.locator('#autosave')).not.toBeChecked();
  await expect(page.locator('#work-offer')).toBeHidden();
  await page.locator('#height').fill('12');
  await page.locator('#local-work summary').click();
  await page.locator('#autosave').check();
  await saved(page);
  await page.reload();
  await ready(page);
  accept(page);
  await page.locator('#discard-work').click();
  await expect(page.locator('#local-work')).toHaveAttribute('data-state', 'title');
  await page.reload();
  await ready(page);
  await expect(page.locator('#work-offer')).toBeHidden();
});

test('concurrent tabs cannot overwrite a newer revision', async ({ page, context }) => {
  const other = await context.newPage();
  await Promise.all([start(page), start(other)]);
  await page.locator('#height').fill('10');
  await ready(page);
  await saved(page);
  await other.locator('#height').evaluate(field => {
    for (const value of ['1', '12', '13', '14']) {
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await expect(other.locator('#work-warning')).toContainText('Otra pestaña');
  await ready(other);
  await other.close();
  await page.reload();
  await ready(page);
  await resume(page);
  await expect(page.locator('#height')).toHaveValue('10');
});

test('redo saves the exact metric depth, failed imports leave it intact', async ({ page }) => {
  await start(page);
  await importFile(page, 'examples/v5/thread-insert.json');
  await page.locator('#metric-pitch').selectOption('0.75');
  await page.locator('#undo').click();
  await page.locator('#redo').click();
  await ready(page);
  await saved(page);
  await page.locator('#import-config').setInputFiles({
    name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{'),
  });
  await expect(page.locator('#status')).toHaveAttribute('role', 'alert');
  await page.reload();
  await ready(page);
  await resume(page);
  await ready(page);
  expect(JSON.parse((await download(page, 'config')).data).thread.threadDepth).toBe(5 * Math.sqrt(3) * .75 / 16);
});

test('blocked storage keeps generation, undo and downloads available', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', {
    get() { throw new DOMException('Denied', 'SecurityError'); },
  }));
  await start(page);
  await expect(page.locator('#work-warning')).toContainText('No se puede guardar');
  await page.locator('#height').fill('9');
  await page.locator('#undo').click();
  await ready(page);
  expect(JSON.parse((await download(page, 'config')).data).grid.height).toBe(8);
});

test('quota failure rolls back the entire write and keeps both copies', async ({ page }) => {
  await start(page);
  await page.locator('#height').fill('10');
  await ready(page);
  await saved(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (data, key) {
      if (key === 'valid') throw new DOMException('Full', 'QuotaExceededError');
      return put.call(this, data, key);
    };
  });
  await page.locator('#height').fill('11');
  await expect(page.locator('#work-warning')).toContainText('No hay espacio');
  await ready(page);
  await page.reload();
  await ready(page);
  await resume(page);
  await expect(page.locator('#height')).toHaveValue('10');
});

test('damaged draft falls back to the valid copy, future formats remain untouched', async ({ page }) => {
  await start(page);
  await page.locator('#height').fill('10');
  await ready(page);
  await saved(page);
  const damage = key => page.evaluate(key => new Promise((resolve, reject) => {
    const request = indexedDB.open('killflash.work');
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction('editor', 'readwrite');
      tx.objectStore('editor').put({ version: 99 }, key);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = reject;
    };
  }), key);
  await damage('draft');
  await page.reload();
  await ready(page);
  await expect(page.locator('#work-warning')).toContainText('dañados');
  await expect(page.locator('#resume-work')).toBeHidden();
  await resume(page, 'resume-valid');
  await ready(page);
  await saved(page);
  await expect(page.locator('#height')).toHaveValue('10');
  await damage('meta');
  await page.reload();
  await ready(page);
  await expect(page.locator('#work-warning')).toContainText('otra versión');
  await page.locator('#height').fill('12');
  await ready(page);
  await page.reload();
  await ready(page);
  await expect(page.locator('#work-warning')).toContainText('otra versión');
});
