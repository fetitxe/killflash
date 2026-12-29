import { test, expect, ready, openApp, importFile, fits, visibleFocus, accessibility } from './app.js';
import { asFile, download } from './downloads.js';

test('SVG skips Three.js and a failed renderer request falls back without losing downloads', async ({ page }) => {
  const renderer = [];
  page.on('request', request => {
    if (/\/(viewer|three-core)-.*\.js$/.test(request.url())) renderer.push(request.url());
  });
  await openApp(page, '?view=svg');
  expect(renderer).toHaveLength(0);
  let blocked = false;
  await page.route('**/assets/viewer-*.js', route => {
    blocked = true;
    return route.abort();
  });
  await openApp(page);
  if (await page.evaluate(() => !!window.WebGL2RenderingContext)) expect(blocked).toBe(true);
  await expect(page.locator('.fallback-plan path')).toBeVisible();
  await expect(page.locator('[data-view="perspective"]')).toBeDisabled();
  expect((await download(page, 'body')).data.length).toBeGreaterThan(84);
});

test('@smoke late imports cannot replace a newer file or a manual change', async ({ page }) => {
  // Delay the actual read, including the case where a stale file fails JSON parsing.
  await page.addInitScript(() => {
    const read = File.prototype.text;
    File.prototype.text = async function () {
      if (this.name === 'slow.json') await new Promise(resolve => { window.finishRead = resolve; });
      return read.call(this);
    };
  });
  await openApp(page, '?view=svg');
  const input = page.locator('#import-config');
  for (const edit of [false, true]) {
    const stale = asFile(edit ? { diameter: 30 } : { schemaVersion: 999 });
    await input.setInputFiles({ ...stale, name: 'slow.json' });
    await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
    if (edit) await page.locator('#height').fill('9');
    else await input.setInputFiles('examples/v5/outer.json');
    await ready(page);
    await page.evaluate(() => { window.finishRead(); delete window.finishRead; });
    const data = JSON.parse((await download(page, 'config')).data);
    expect(data.mount.position).toBe('external');
    expect(data.optic.diameter).toBe(40);
    expect(data.grid.height).toBe(edit ? 9 : 8);
  }
  await input.setInputFiles(asFile({ unrelated: true }));
  await expect(page.locator('#status')).toHaveAttribute('role','alert');
  await expect(page.locator('#import-notice')).toBeEmpty();
  await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
});

test('returning to each side restores its own measurements, sleeve count and sample labels', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openApp(page, '?view=svg');
  const axis = (key, value) => page.locator('[name="' + key + '"][value="' + value + '"]').click();
  await page.locator('#diameter').fill('37');
  await axis('position', 'external');
  await page.locator('#diameter').fill('43');
  await axis('construction', 'retainer');
  await page.locator('#retention').selectOption('sleeve');
  await ready(page);
  await expect(page.locator('[name=construction]:checked + span')).toContainText('4 piezas');
  await expect(page.locator('#download-coupon')).toContainText('ZIP');
  await page.locator('a[href="#preview"]').click();
  await page.locator('#preview-kind').selectOption('coupon');
  await expect(page.locator('#show-cartridge + span')).toContainText('Aro');
  await page.locator('#language a[lang="en"]').click();
  await expect(page.locator('#show-cartridge + span')).toContainText('test ring');
  await expect(page.locator('[name=construction]:checked + span')).toContainText('4 parts');
  await fits(page);
  await page.locator('a[href="#settings"]').click();
  await axis('position', 'internal');
  await ready(page);
  await expect(page.locator('#diameter')).toHaveValue('37');
  await expect(page.locator('#download-coupon')).toContainText('STL');
  await expect(page.locator('#download-cartridge')).toBeDisabled();
  await axis('position', 'external');
  await ready(page);
  await expect(page.locator('#diameter')).toHaveValue('43');
  await expect(page.locator('#retention')).toHaveValue('sleeve');
  await page.locator('#reset-parameters').press('Enter');
  await ready(page);
  await expect(page.locator('#reset-parameters')).toBeFocused();
  await visibleFocus(page);
  await expect(page.locator('#diameter')).toHaveValue('40');
});

test('offline storage, enlarged text, SVG and keyboard access with a threaded cartridge', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window,'localStorage',{ get() { throw new Error('Storage unavailable'); } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, '?view=svg');
  await importFile(page, 'examples/v5/thread-insert-plug.json');
  await page.locator('#language a[lang="en"]').click();
  await page.addStyleTag({ content: 'html { font-size: 200% }' });
  await fits(page);
  await page.locator('#threadPitch').focus();
  await visibleFocus(page);
  await page.locator('a[href="#preview"]').click();
  await page.locator('#inspect').click();
  await expect(page.locator('#longitudinal svg[role=img]')).toBeVisible();
  await fits(page);
  await accessibility(page);
  expect((await download(page, 'retainer')).name).toMatch(/threaded.*retainer\.stl$/);
});
