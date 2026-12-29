import { test, expect, ready, openApp } from './app.js';
import { references } from '../scripts/reference.mjs';
import { serializeConfig, validateConfig } from '../src/io/config.js';
import { componentIds } from '../src/matrix.js';
import { download } from './downloads.js';

// The file-import audit starts at an already selected configuration. Here each
// case starts at the standard insert and only uses visible form controls.
test.use({ trace: 'off' });
test('@exhaustive reach every assembly through the editor without importing or resetting', async ({ page }) => {
  test.setTimeout(20 * 60 * 1000);
  let count = 0;
  for (const { id, config } of references()) {
    await test.step(id, async () => {
      await openApp(page, '?view=svg');
      for (const field of ['position', 'shape', 'construction']) {
        const radio = page.locator('[name="' + field + '"][value="' + config[field] + '"]');
        if (!await radio.isChecked()) await radio.click();
      }
      if (config.stop !== 'none') {
        const length = page.locator('#mountLength');
        if (await length.inputValue() === '0') await length.fill(String(config.mountLength));
        await page.locator('#stop').selectOption(config.stop);
      }
      if (config.retention !== 'direct') await page.locator('#retention').selectOption(config.retention);
      if (config.oRingCount !== 'none') {
        const group = page.locator('[data-control-group="group.retention"]');
        if (!await group.evaluate(node => node.open)) await group.locator(':scope > summary').click();
        await page.locator('#oRingCount').selectOption(config.oRingCount);
      }
      await page.locator('#parameters [type=submit]').click();
      await ready(page);
      const parts = componentIds(config);
      await expect(page.locator('.fallback-plan path')).toHaveCount(parts.length);
      await expect(page.locator('[name=construction]:checked + span')).toHaveText(new RegExp('^' + parts.length + ' '));
      for (const key of parts) await expect(page.locator('[data-export="' + key + '"]')).toBeEnabled();
      const saved = await download(page, 'config');
      expect(JSON.parse(saved.data)).toEqual(JSON.parse(JSON.stringify(serializeConfig(validateConfig(config).p))));
      count++;
    });
  }
  expect(count).toBe(90);
});
