import { test, expect, openApp, ready, fits, accessibility, importFile } from './app.js';
import { download } from './downloads.js';

async function save(page, name) {
  await page.locator('#open-library').click();
  await page.locator('#design-name').fill(name);
  await page.locator('#save-design').click();
  await expect(page.locator('#library-status')).toContainText(name);
  await page.locator('#library-close').click();
}

async function start(page) {
  await page.locator('#open-library').click();
  await page.locator('#library-compare').click();
  await expect(page.locator('#cmp-edit-A')).toBeEnabled();
}
const tab = (page, key) => page.locator('[data-tab=' + key + ']').click();
const row = (page, key) => page.locator('[data-metric="' + key + '"] td');

test('@smoke compare current and saved designs without mutating editor, library, history or STL', async ({ page }) => {
  await openApp(page, '?view=svg');
  await save(page, 'Original <A>');
  await page.locator('#height').fill('4');
  await ready(page);
  const original = await download(page, 'body');
  await start(page);
  await expect(page.locator('.cmp-stage svg')).toHaveCount(2);
  await expect(row(page, 'total')).toHaveText(['4','8','+4']);
  await tab(page, 'dimensions');
  await expect(row(page,'total')).toHaveText(['4','8','+4','+100 %']);
  await page.locator('#cmp-only').check();
  await expect(row(page, 'cells')).toHaveCount(0);
  await page.locator('#cmp-swap').click();
  await expect(row(page,'total')).toHaveText(['8','4','-4','-50 %']);
  await page.locator('#cmp-B').selectOption('1');
  await expect(page.locator('#cmp-content')).toContainText('Sin diferencias');
  await page.keyboard.press('Escape');
  await expect(page.locator('#library-compare')).toBeFocused();
  await expect(page.locator('#library article')).toHaveCount(1);
  await page.locator('#library-close').click();
  expect((await download(page, 'body')).data.equals(original.data)).toBe(true);
  await page.locator('#undo').click();
  await ready(page);
  await expect(page.locator('#height')).toHaveValue('8');
});

test('shared optical controls, independent denominators, late work and mobile English', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('./?view=svg');
  await ready(page);
  await save(page, 'Original');
  await page.locator('#height').fill('4');
  await ready(page);
  await start(page);
  await expect(page.locator('#cmp-mode')).toHaveValue('single');
  await expect(page.locator('#cmp-title')).toHaveText('Compare designs');
  await tab(page, 'optics');
  await page.locator('#cmp-angle').fill('10');
  await expect(row(page,'opt.net.%')).toHaveText(['48.7733','29.6156','-19.1577 pp']);
  await expect(page.locator('.cmp-chart polyline')).toHaveCount(2);
  await page.locator('.cmp-sliders select').selectOption({ index: 1 });
  await page.locator('#cmp-azimuth').fill('90');
  await page.locator('#cmp-angle').fill('43');
  await expect(row(page,'opt.angular.mm²')).toHaveText(['0','0','0']);
  await expect(page.locator('.cmp-maps svg')).toHaveCount(2);
  await fits(page);
  expect(await page.locator('#design-comparison').evaluate(d => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(1);
  if (browserName === 'chromium') await accessibility(page);
  await page.locator('#cmp-angle').fill('5');
  await page.locator('#cmp-back').click();
  await expect(page.locator('#design-comparison')).toHaveCount(0);
  await expect(page.locator('#height')).toHaveValue('4');
});

test('two saved designs, incompatible measurements and explicit edit through undo', async ({ page, browserName }) => {
  await openApp(page, '?view=svg');
  await save(page, 'Insert');
  await importFile(page, 'examples/v5/captured.json');
  await save(page, 'External');
  await page.locator('#height').fill('0');
  await expect(page.locator('#download')).toBeDisabled();
  await start(page);
  await expect(page.locator('#cmp-A option')).toHaveCount(2);
  await expect(page.locator('.cmp-layers input')).toHaveCount(3);
  await page.locator('#cmp-view').selectOption('section');
  await page.locator('#cmp-mode').selectOption('overlay');
  await expect(page.locator('.cmp-stage svg path')).toHaveCount(3);
  await page.locator('.cmp-layers input').first().uncheck();
  await expect(page.locator('.cmp-stage svg path')).toHaveCount(2);
  await tab(page, 'dimensions');
  await expect(row(page, 'dim.insertFit')).toHaveText(['No aplica','39,8','—','—']);
  if (browserName === 'chromium') await accessibility(page);
  await page.locator('#cmp-edit-B').click();
  await ready(page);
  await expect(page.locator('#stat-cells')).toHaveText('121');
  await page.locator('#undo').click();
  await expect(page.locator('#download')).toBeDisabled();
  await expect(page.locator('#height')).toHaveValue('0');
});

test('a concurrent rename blocks stale comparison imports and restores the current export', async ({ page, context }) => {
  await openApp(page,'?view=svg');
  await save(page, 'Saved');
  await start(page);
  const other = await context.newPage();
  await openApp(other,'?view=svg');
  await other.locator('#open-library').click();
  other.once('dialog', d => d.accept('Renamed'));
  await other.locator('#library [data-action=rename]').click();
  await expect(other.locator('#library article h3')).toHaveText('Renamed');
  await other.close();
  expect(await page.locator('#cmp-edit-B').evaluate(button => {
    button.click();
    return !document.querySelector('[data-export]:enabled');
  })).toBe(true);
  await expect(page.locator('#library-status')).toContainText('ha cambiado');
  await page.locator('#library-close').click();
  await ready(page);
  await expect(page.locator('#undo')).toBeDisabled();
});

test('shared WebGL camera, overlay, toggle, disposal and editor invalidation', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium');
  await openApp(page);
  await save(page, 'A');
  await page.locator('#height').fill('5');
  await ready(page);
  await start(page);
  const canvas = page.locator('.cmp-stage canvas');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + 120, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 170, box.y + 125, { steps: 4 });
  await page.mouse.up();
  await page.locator('#cmp-plus').click();
  await page.locator('#cmp-mode').selectOption('overlay');
  await page.locator('#cmp-view').selectOption('top');
  // Sample the canvas alone so a changing checkbox or badge cannot pass this assertion.
  // With identical footprints, A must still contribute through translucent B.
  const overlay = await canvas.screenshot();
  for (const layer of await page.locator('.cmp-layers input').all()) {
    await layer.uncheck();
    await expect.poll(async () => (await canvas.screenshot()).equals(overlay)).toBe(false);
    await layer.check();
    await expect.poll(async () => (await canvas.screenshot()).equals(overlay)).toBe(true);
  }
  await page.locator('#cmp-edges').check();
  await page.locator('#cmp-mode').selectOption('single');
  await page.locator('#cmp-toggle button').last().click();
  await expect(page.locator('.cmp-stage .cmp-b:visible')).toHaveCount(1);
  await expect(canvas).toBeVisible();
  await accessibility(page);
  await tab(page, 'optics');
  await expect(canvas).toHaveCount(0);
  await page.locator('#height').evaluate(el => {
    el.value = '7';
    el.dispatchEvent(new Event('input',{ bubbles:true }));
  });
  await expect(page.locator('#design-comparison')).toHaveCount(0);
  await page.locator('#library-close').click();
  await ready(page);
  await expect(page.locator('#height')).toHaveValue('7');
});
