import { test, expect, openApp, ready, importFile } from './app.js';
import { download } from './downloads.js';

test('a late real mesh cannot unlock an invalid draft or replace the next revision', async ({ page }) => {
  await page.addInitScript(() => {
    const Native = window.Worker;
    window.Worker = class extends Native {
      constructor(...args) {
        super(...args);
        this.addEventListener('message', event => {
          if (!window.holdMesh || event.data.kind !== 'generate' || !event.data.ok) return;
          window.holdMesh = false;
          event.stopImmediatePropagation();
          const receive = this.onmessage;
          window.deliverLate = () => receive.call(this, event);
        });
      }
    };
  });
  await openApp(page, '?view=svg');
  const field = page.locator('#height');
  await page.evaluate(() => { window.holdMesh = true; });
  await field.fill('12');
  await page.waitForFunction(() => window.deliverLate !== undefined);
  await field.fill('');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await page.evaluate(() => window.deliverLate());
  await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
  await page.locator('#language a[lang="en"]').click();
  await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
  await field.fill('7.125');
  await ready(page);
  await page.evaluate(() => { window.deliverLate(); delete window.deliverLate; });
  const result = JSON.parse((await download(page, 'config')).data);
  expect(result.grid.height).toBe(7.125);
});

test('a verified suggestion detached by undo cannot edit the restored configuration', async ({ page }) => {
  await openApp(page, '?view=svg');
  await importFile(page, 'examples/v5/captured.json');
  const original = (await download(page, 'body')).data;
  const position = page.locator('#oRingPosition');
  await position.evaluate(input => { input.closest('details').open = true; });
  await position.fill('0.4');
  await page.locator('#comparison .corrections button').first().evaluate(button => {
    window.tryOldSuggestion = () => button.click();
  });
  await page.locator('#undo').click();
  await ready(page);
  await page.evaluate(() => { window.tryOldSuggestion(); delete window.tryOldSuggestion; });
  await expect(page.locator('#redo')).toBeEnabled();
  await expect(page.locator('#download')).toBeEnabled();
  expect((await download(page, 'body')).data.equals(original)).toBe(true);
});

test('closing the viewer retires its canvas, handlers and available WebGL context', async ({ page, browserName }) => {
  await openApp(page);
  const result = await page.evaluate(async () => {
    const canvas = document.querySelector('#viewport canvas');
    if (!canvas) return null;
    const gl = canvas.getContext('webgl2');
    const canLose = !!gl.getExtension('WEBGL_lose_context');
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
    const key = new KeyboardEvent('keydown', { key: 'Home', cancelable: true });
    canvas.dispatchEvent(key);
    await new Promise(resolve => requestAnimationFrame(resolve));
    return { connected: canvas.isConnected, handled: key.defaultPrevented, released: !canLose || gl.isContextLost() };
  });
  if (result === null && browserName !== 'chromium') {
    await expect(page.locator('.fallback-plan path')).toBeVisible();
    return;
  }
  expect(result).toEqual({ connected: false, handled: false, released: true });
});

test('pagehide releases the optical channel and a queued edit cannot restart the editor', async ({ page }) => {
  await page.addInitScript(() => {
    const Native = window.Worker;
    window.channelLog = [];
    window.Worker = class extends Native {
      postMessage(data, ...args) {
        window.channelLog.push(data.release ? 'release' : data.kind);
        super.postMessage(data, ...args);
      }
    };
  });
  await openApp(page, '?view=svg');
  await page.locator('#optics').click();
  await expect(page.locator('#opt-map svg')).toBeVisible();
  const messages = await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
    document.getElementById('parameters').dispatchEvent(new Event('submit', { cancelable: true }));
    return window.channelLog;
  });
  expect(messages).toEqual(['generate', 'optics', 'release']);
  await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
  await expect(page.locator('#optics')).toBeDisabled();
  await expect(page.locator('#opt-map svg')).toHaveCount(0);
});
