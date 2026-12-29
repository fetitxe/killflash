import { test, expect, openApp, visibleFocus, fits, ready, accessibility } from './app.js';

const sizes = [[320, 568], [360, 640], [390, 844], [430, 932], [844, 390],
  [768, 1024], [1024, 768], [1366, 768], [1920, 1080]];

for (const [width, height] of sizes) {
  test((width === 320 ? '@smoke ' : '') + 'layout and focus ' + width + '×' + height, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openApp(page, '?view=svg');
    await fits(page);
    await page.locator('a[href="#settings"]').press('Enter');
    const summaries = page.locator('#parameters .advanced-options:visible > summary');
    const count = await summaries.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      await summaries.nth(i).focus();
      await visibleFocus(page);
    }
    await page.locator('#height').focus();
    await visibleFocus(page);
    await fits(page);
    await page.locator('a[href="#preview"]').click();
    await page.locator('#optics').click();
    await expect(page.locator('#opt-map svg')).toBeVisible();
    await fits(page);
    await page.locator('#language a[lang="en"]').click();
    await page.locator('#opt-report summary').click();
    await expect(page.locator('#opt-values dl')).toBeVisible();
    await fits(page);
    await page.locator('a[href="#settings"]').click();
    await expect(page.locator('#height')).toBeFocused();
    await visibleFocus(page);
  });
}

test('small screens keep every Tab stop accessible while editing and resizing', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openApp(page);
  await page.locator('a[href="#settings"]').press('Enter');
  let done = false;
  for (let i = 0; i < 50; i++) {
    await page.keyboard.press('Tab');
    await visibleFocus(page);
    if (await page.locator('#parameters [type=submit]').evaluate(el => el === document.activeElement)) {
      done = true;
      break;
    }
  }
  expect(done).toBe(true);
  await page.locator('#height').focus();
  await page.setViewportSize({ width: 320, height: 310 });
  await expect(page.locator('#preview')).toHaveCSS('position', 'relative');
  await visibleFocus(page);
  await page.locator('#height').fill('9');
  await ready(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await visibleFocus(page);
  await expect(page.locator('#height')).toHaveValue('9');
  await accessibility(page);
});

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('touch navigation, model controls and return to the editor', async ({ page }) => {
    await openApp(page);
    await page.locator('a[href="#preview"]').tap();
    await expect(page.locator('#preview-kind')).toBeVisible();
    await page.locator('#preview-kind').selectOption('coupon');
    await page.locator('#optics').tap();
    await expect(page.locator('#opt-map svg')).toBeVisible();
    await expect(page.locator('#preview-kind')).toHaveValue('full');
    await page.locator('a[href="#settings"]').tap();
    await expect(page.locator('#settings')).toBeFocused();
    await expect.poll(() => page.evaluate(() => {
      const heading = document.querySelector('#settings .section-heading').getBoundingClientRect();
      const preview = document.querySelector('#preview').getBoundingClientRect();
      return heading.top >= preview.bottom && heading.bottom <= innerHeight;
    })).toBe(true);
    await fits(page);
  });
});
