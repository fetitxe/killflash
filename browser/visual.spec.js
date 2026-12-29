import { test, expect, openApp, importFile, ready, fits, visibleFocus } from './app.js';

// Compare vector artwork at a fixed scale. Keep labels in the full captures
// but avoid treating OS-specific font rendering as changes to the geometry.
async function diagram(page, selector, name, width, height) {
  const box = page.locator(selector);
  await expect(box).toBeVisible();
  const style = await page.addStyleTag({ content: `
    ${selector} {
      position: fixed !important; top: 0 !important; left: 0 !important;
      width: ${width}px !important; height: ${height}px !important;
      margin: 0 !important; z-index: 9999 !important; background: ${selector.includes('guide') ? '#f1f3ee' : '#171c19'};
    }
    ${selector} text, ${selector} button { visibility: hidden !important; }
  ` });
  try {
    await expect(box).toHaveScreenshot(name + '.png', {
      animations: 'disabled', threshold: .2, maxDiffPixelRatio: .005,
    });
  } finally { await style.evaluate(el => el.remove()); }
}

test('measurement guide, assembled section and optical aperture', async ({ page }) => {
  await openApp(page, '?view=svg');
  await importFile(page, 'examples/v5/captured.json');
  const help = page.locator('[data-measure-group="group.diameter"]');
  if (!await help.evaluate(node => node.open)) await help.locator('summary').click();
  const marks = help.locator('[data-measurement]');
  await expect(marks).toHaveCount(3);
  for (const button of await marks.all()) {
    const key = await button.getAttribute('aria-controls');
    const label = await page.locator('[data-control-label="' + key + '"]').textContent();
    await expect(button).toHaveAttribute('title', label);
  }
  await diagram(page, '#measurement-guide .measure-drawing:nth-child(1 of .measure-drawing)', 'guide', 300, 204);
  await diagram(page, '#measurement-guide .measure-drawing:nth-child(2 of .measure-drawing)', 'face', 300, 148);
  await page.locator('#inspect').click();
  await page.locator('#assembly-mode').click();
  await page.locator('#dimension-choice').selectOption('play');
  await expect(page.locator('#motion-x')).toBeVisible();
  await diagram(page, '#longitudinal', 'section', 480, 280);
  await page.locator('#optics').click();
  await diagram(page, '#opt-map', 'aperture', 300, 300);
});

test('mobile editor recovers the original field after an error and language change', async ({ page }, info) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openApp(page, '?view=svg');
  const input = page.locator('#height');
  const block = page.locator('[data-field="height"]');
  const capture = async () => {
    await input.focus();
    await fits(page);
    return block.screenshot({ animations: 'disabled', caret: 'hide' });
  };
  const initial = await capture();
  await input.fill('0');
  await input.press('Enter');
  await expect(page.locator('#error-height')).toBeVisible();
  await visibleFocus(page);
  await info.attach('error-es', { body: await page.screenshot(), contentType: 'image/png' });
  await page.locator('.undo-change').click();
  await ready(page);
  await page.locator('#language a[lang="en"]').click();
  expect((await capture()).equals(initial)).toBe(false);
  await info.attach('field-en', { body: await page.screenshot(), contentType: 'image/png' });
  await page.locator('#language a[lang="es"]').click();
  await expect.poll(async () => (await capture()).equals(initial)).toBe(true);
});
