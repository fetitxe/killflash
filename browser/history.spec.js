import { test, expect, openApp, ready, fits, importFile, accessibility, visibleFocus } from './app.js';
import { download, asFile } from './downloads.js';

const json = async page => JSON.parse((await download(page, 'config')).data);
const step = async (page, direction) => {
  const locked = await page.locator('#' + direction).evaluate(button => {
    if (button.disabled) return false;
    button.click();
    return !document.querySelector('[data-export]:enabled');
  });
  expect(locked).toBe(true);
};
const axis = (page, name, value) => page.locator('[name="' + name + '"][value="' + value + '"]').click();

test('@exhaustive 105 edits retain exactly 100 undo and redo steps and the final STL', async ({ page }) => {
  test.setTimeout(180000);
  await openApp(page, '?view=svg');
  await page.evaluate(() => {
    const field = document.getElementById('height');
    for (let i = 1; i <= 105; i++) {
      field.focus();
      field.value = String(8 + i / 10);
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.blur();
      if (document.querySelector('[data-export]:enabled')) throw Error('Export while editing');
    }
  });
  await ready(page);
  const body = await download(page, 'body');
  for (const direction of ['undo', 'redo']) {
    const sequence = await page.evaluate(async name => {
      const values = [], button = document.getElementById(name);
      while (!button.disabled && values.length <= 100) {
        button.click();
        if (document.querySelector('[data-export]:enabled')) throw Error('Stale export');
        values.push(Number(document.getElementById('height').value));
        if (values.length % 10 === 0) await new Promise(resolve => requestAnimationFrame(resolve));
      }
      return values;
    }, direction);
    expect(sequence).toEqual(Array.from({ length: 100 }, (_, i) =>
      (direction === 'undo' ? 184 - i : 86 + i) / 10));
    await ready(page);
    expect((await json(page)).grid.height).toBe(sequence.at(-1));
  }
  expect((await download(page, 'body')).data.equals(body.data)).toBe(true);
});

test('reload clears the history and blocks downloads before the renderer arrives', async ({ page }) => {
  // Start in SVG so the renderer is not cached, even on WebKit reloads.
  await openApp(page, '?view=svg');
  await page.locator('#height').fill('9');
  await ready(page);
  await expect(page.locator('#undo')).toBeEnabled();
  await page.evaluate(() => history.replaceState(null, '', location.pathname));
  let release, requests = 0;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/assets/viewer-*.js', async route => {
    requests++;
    await pending;
    await route.continue();
  });
  try {
    await page.reload({ waitUntil: 'domcontentloaded' });
    if (await page.evaluate(() => !!window.WebGL2RenderingContext)) {
      await expect.poll(() => requests).toBe(1);
      await expect(page.locator('main')).toHaveAttribute('inert','');
      await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
    }
    await expect(page.locator('#undo')).toBeDisabled();
    await expect(page.locator('#redo')).toBeDisabled();
  } finally { release(); }
  await ready(page);
  await expect(page.locator('#height')).toHaveValue('8');
});

test('@smoke grouped edits, invalid states, shortcuts, view-only changes and new branches', async ({ page }) => {
  await openApp(page, '?view=svg');
  const height = page.locator('#height');
  const undo = page.locator('#undo'), redo = page.locator('#redo');
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
  await height.fill('1');
  await ready(page);
  await height.pressSequentially('2');
  await ready(page);
  await expect(height).toHaveValue('12');
  await page.locator('#language a[lang="en"]').click();
  await expect(undo).toHaveAccessibleName(/^Undo · /);
  await page.locator('#inspect').click();
  await page.keyboard.press('Control+z');
  await expect(height).toHaveValue('8');
  await expect(undo).toBeDisabled();
  await page.keyboard.press('Control+Shift+z');
  await expect(height).toHaveValue('12');
  await ready(page);
  await height.fill('');
  await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
  await step(page, 'undo');
  await ready(page);
  await expect(height).toHaveValue('12');
  await step(page, 'redo');
  await expect(height).toHaveValue('');
  await expect(height).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
  await undo.click();
  await ready(page);
  await height.fill('9');
  await expect(redo).toBeDisabled();
  await ready(page);
  expect((await json(page)).grid.height).toBe(9);
});

test('restore multipart imports, reset, drafts and byte-identical exported geometry', async ({ page }) => {
  await openApp(page, '?view=svg');
  await page.locator('#diameter').fill('42');
  await ready(page);
  const initial = await json(page);
  const body = await download(page, 'body');
  await importFile(page, 'examples/v5/cartridge-sleeve-retainer.json');
  const saved = await json(page);
  const full = await download(page, 'all'), coupon = await download(page, 'coupon');
  await page.locator('#reset-parameters').click();
  await ready(page);
  await step(page, 'undo');
  await ready(page);
  expect(await json(page)).toEqual(saved);
  await step(page, 'undo');
  await ready(page);
  expect(await json(page)).toEqual(initial);
  expect((await download(page, 'body')).data.equals(body.data)).toBe(true);
  await page.locator('#settings').focus();
  await page.keyboard.press('Control+y');
  await expect(page.locator('#download-sleeve')).toBeEnabled();
  expect(await json(page)).toEqual(saved);
  for (const [kind, file] of [['all', full], ['coupon', coupon]])
    expect((await download(page, kind)).data.equals(file.data)).toBe(true);
  await axis(page, 'position', 'internal');
  await expect(page.locator('#diameter')).toHaveValue('42');
  await step(page, 'undo');
  await ready(page);
  expect(await json(page)).toEqual(saved);
  await step(page, 'redo');
  await ready(page);
  expect(await json(page)).toEqual(initial);
});

test('thread presets undo as one edit at full precision and survive rapid changes', async ({ page }) => {
  await openApp(page, '?view=svg');
  await importFile(page, 'examples/v5/thread-insert.json');
  const before = await json(page);
  await page.locator('#metric-pitch').selectOption('0.75');
  await ready(page);
  const metric = await json(page);
  expect(metric.thread.threadDepth).toBe(5 * Math.sqrt(3) * .75 / 16);
  await step(page, 'undo');
  await step(page, 'redo');
  await step(page, 'undo');
  await ready(page);
  expect(await json(page)).toEqual(before);
  await step(page, 'redo');
  await ready(page);
  expect(await json(page)).toEqual(metric);
  await expect(page.locator('#metric-pitch')).toHaveValue('0.75');
});

test('optional features, derived sizes and mounting choices are reversible in order', async ({ page }) => {
  await openApp(page, '?view=svg');
  await importFile(page, 'examples/v5/cartridge-sleeve-retainer.json');
  const saved = await json(page);
  const reveal = field => page.locator('#' + field).evaluate(input => {
    const section = input.closest('details');
    if (section) section.open = true;
  });
  await reveal('sleeveLip');
  await page.locator('#sleeveLip').uncheck();
  await reveal('openingMode');
  await page.locator('#openingMode').selectOption('custom');
  await ready(page);
  const custom = await json(page);
  expect(custom.grid.opticalDiameter).toBe(saved.grid.opticalDiameter);
  expect(custom.grid.openingMode).toBe('custom');
  await axis(page, 'construction', 'integral');
  await page.locator('#retention').selectOption('direct');
  await axis(page, 'shape', 'cone');
  await axis(page, 'position', 'internal');
  await page.keyboard.press('Control+z');
  await expect(page.locator('[name=position][value=external]')).toBeFocused();
  for (let i = 0; i < 3; i++) await step(page, 'undo');
  await ready(page);
  expect(await json(page)).toEqual(custom);
  await step(page, 'undo');
  await expect(page.locator('#sleeveLip')).not.toBeChecked();
  await step(page, 'undo');
  await ready(page);
  expect(await json(page)).toEqual(saved);
  await step(page, 'redo');
  await step(page, 'redo');
  await ready(page);
  expect(await json(page)).toEqual(custom);
});

test('changing ring count and undo restore the same conical fields in the editor and JSON', async ({ page }) => {
  await openApp(page, '?view=svg');
  await axis(page, 'position', 'external');
  await axis(page, 'construction', 'visor');
  await axis(page, 'shape', 'cone');
  await page.locator('#retention').selectOption('rings');
  const group = page.locator('[data-control-group="group.retention"]');
  if (!await group.evaluate(node => node.open)) await group.locator(':scope > summary').click();
  const count = page.locator('#oRingCount');
  const second = page.locator('#oRingSecondID');
  await count.selectOption('two');
  await expect(second).toBeVisible();
  await second.fill('38.5');
  await ready(page);
  const pair = await json(page);
  expect(pair.fit.oRingSecondID).toBe(38.5);
  await count.selectOption('one');
  await expect(second).toBeHidden();
  await ready(page);
  const single = await json(page);
  expect(single.fit.oRingCount).toBe('one');
  expect(single.fit).not.toHaveProperty('oRingSecondID');
  expect(single.fit).not.toHaveProperty('oRingSecondPosition');
  await step(page, 'undo');
  await ready(page);
  await expect(second).toHaveValue('38.5');
  await expect(page.locator('[data-field="oRingSecondID"]')).toHaveJSProperty('hidden', false);
  expect(await json(page)).toEqual(pair);
});

test('undo cancels a late import and failed files never create an edit', async ({ page }) => {
  await page.addInitScript(() => {
    const read = File.prototype.text;
    File.prototype.text = async function () {
      if (this.name === 'slow.json') await new Promise(resolve => { window.complete = resolve; });
      return read.call(this);
    };
  });
  await openApp(page, '?view=svg');
  const picker = page.locator('#import-config');
  await picker.setInputFiles(asFile({ invalid: true }));
  await expect(page.locator('#status')).toHaveAttribute('role','alert');
  await expect(page.locator('#undo')).toBeDisabled();
  await page.locator('#height').fill('10');
  await ready(page);
  await picker.setInputFiles({ ...asFile({ diameter: 30 }), name: 'slow.json' });
  await step(page, 'undo');
  await page.evaluate(() => window.complete());
  await ready(page);
  const saved = await json(page);
  expect(saved.grid.height).toBe(8);
  expect(saved.optic.diameter).toBe(40);
  await step(page, 'redo');
  await ready(page);
  expect((await json(page)).grid.height).toBe(10);
});

test('corrections restore the invalid draft, then the original measurement on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openApp(page, '?view=svg');
  await importFile(page, 'examples/v5/captured.json');
  const original = await json(page);
  const position = page.locator('#oRingPosition');
  await position.evaluate(input => { input.closest('details').open = true; });
  await position.fill('0.4');
  await page.locator('#comparison .corrections button').first().click();
  await ready(page);
  await expect(page.locator('#undo')).toHaveAccessibleName(/Corrección/);
  const corrected = await json(page);
  await page.locator('#undo').click();
  await expect(position).toHaveValue('0.4');
  await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
  await page.locator('#undo').click();
  await ready(page);
  expect(await json(page)).toEqual(original);
  await step(page, 'redo');
  await step(page, 'redo');
  await ready(page);
  expect(await json(page)).toEqual(corrected);
  await fits(page);
  // Return from downloads and verify both actions clear the sticky preview.
  await page.locator('#reset-parameters').focus();
  await visibleFocus(page);
  await page.keyboard.press('Tab');
  await expect(page.locator('#parameters [type=submit]')).toBeFocused();
  await visibleFocus(page);
  // Audit the history controls with the editor header in view, not a row
  // partially scrolled under the navigation bar after a download.
  await page.locator('#undo').focus();
  await visibleFocus(page);
  await page.locator('#settings').evaluate(section => section.scrollIntoView({ block: 'start' }));
  await visibleFocus(page);
  await accessibility(page);
});
