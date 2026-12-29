import { test, expect, openApp, ready, fits, visibleFocus } from './app.js';

test('a cone uses the same reference from guide to section and back in both languages', async ({ page }) => {
  await openApp(page, '?view=svg');
  await page.locator('[name=shape][value=cone]').click();
  await ready(page);
  for (const language of ['es', 'en']) {
    await page.locator('#language a[lang="' + language + '"]').click();
    for (const field of ['diameter', 'diameterEnd']) {
      const label = await page.locator('[data-control-label="' + field + '"]').textContent();
      const mark = page.locator('[data-measurement="' + field + '"]');
      await expect(mark).toHaveAttribute('title', label);
      await mark.press('Enter');
      await expect(page.locator('#' + field)).toBeFocused();
      await expect(page.locator('#dimension-choice')).toHaveValue(field);
      await expect(page.locator('#dimension-name')).toHaveText(label);
      await expect(page.locator('#dimension-value')).toHaveAttribute('aria-controls', field);
      await page.locator('#dimension-value').press('Enter');
      await expect(page.locator('#' + field)).toBeFocused();
      await visibleFocus(page);
    }
  }
});

test('optical explanation follows layer, angle, language and invalidation on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openApp(page, '?view=svg');
  await page.locator('#optics').click();
  await page.locator('#opt-report summary').press('Enter');
  const reading = page.locator('#opt-reading');
  await expect(reading).toContainText('Con el montaje');
  await expect(reading).toContainText(await page.locator('#opt-net').textContent());
  await page.locator('#opt-grid').press('Enter');
  await expect(reading).toContainText('por el panal');
  await page.locator('#opt-angle').press('ArrowRight');
  await expect(reading).toContainText('0,1°');
  await expect(page.locator('#opt-angle')).toBeFocused();
  await fits(page);
  await page.locator('#language a[lang="en"]').click();
  await expect(reading).toContainText('At 0.1°');
  await page.locator('#opt-assembly').press('Enter');
  await expect(reading).toContainText('With the mount');
  await expect(reading).toContainText(await page.locator('#opt-net').textContent());
  await fits(page);
  await page.locator('#height').fill('0');
  await expect(reading).toHaveCount(0);
  await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
});
