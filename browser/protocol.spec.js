import { test, expect, openApp, ready } from './app.js';
import { download } from './downloads.js';

test('@smoke incompatible worker replies block all exports until a fresh valid generation', async ({ page }) => {
  // Intercept the real message before the slot sees it. Keep the WASM result,
  // job ID and transport intact, and corrupt only the selected routing field.
  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    window.Worker = class extends NativeWorker {
      constructor(...args) {
        super(...args);
        this.addEventListener('message', event => {
          const field = window.corruptNext;
          if (!field || event.data.kind !== 'generate' || !event.data.ok) return;
          event.data[field] += 1;
          window.corruptNext = null;
        });
      }
    };
  });
  await openApp(page, '?view=svg');
  const height = page.locator('#height');
  for (const [field, value] of [['protocol', 9], ['revision', 11]]) {
    await page.evaluate(key => { window.corruptNext = key; }, field);
    await height.fill(String(value));
    await expect(page.locator('#model-state')).toContainText('Error de generación');
    await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
    await height.fill(String(value + 1));
    await ready(page);
    const json = JSON.parse((await download(page, 'config')).data);
    expect(json.grid.height).toBe(value + 1);
    expect(json.schemaVersion).toBe(5);
  }
});
