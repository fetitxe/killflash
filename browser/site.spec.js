import { test, expect, fits, ready, importFile } from './app.js';
import { download } from './downloads.js';
import { createTranslator } from '../src/i18n.js';
import { canonical, paths } from '../src/site.js';

async function localized(page, language) {
  const t = createTranslator(language);
  await expect(page.locator('html')).toHaveAttribute('lang', language);
  await expect(page).toHaveTitle(t('ui.title'));
  await expect(page.locator('h1')).toHaveText(t('ui.heading'));
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', t('ui.description'));
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical(language));
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', canonical(language));
  await expect(page.locator('#language [aria-current="page"]')).toHaveAttribute('lang', language);
  await expect(page.locator('.model-example img')).toHaveAttribute('alt', t('ui.sampleAlt'));
  await expect(page.locator('.model-example p').first()).toHaveText(t('ui.lead'));
  await fits(page);
}

test.describe('server HTML', () => {
  test.use({ javaScriptEnabled: false });
  test('both localized pages and ordinary links work before JavaScript', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const response = await page.goto('./');
    expect(response.status()).toBe(200);
    for (const language of ['en', 'es']) {
      if (language === 'es') await page.locator('#language [lang="es"]').click();
      await localized(page, language);
      await expect(page.locator('noscript')).toBeVisible();
      await expect(page.locator('#status')).not.toBeVisible();
      const image = page.locator('.model-example img');
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBe(1200);
    }
    await page.locator('#language [lang="en"]').click();
    await localized(page, 'en');
  });
});

for (const language of ['en', 'es']) {
  test('@smoke URL overrides preferences, resources and STL work in ' + language, async ({ page, browserName }) => {
    const other = language === 'en' ? 'es' : 'en';
    await page.addInitScript(preferred => localStorage.setItem('killflash.language', preferred), other);
    const responses = [];
    page.on('response', r => { if (r.url().endsWith('.wasm')) responses.push(r.status()); });
    await page.setViewportSize({ width: 390, height: 844 });
    const response = await page.goto('./' + paths[language] + '?analytics=off');
    expect(response.status()).toBe(200);
    await ready(page);
    await localized(page, language);
    expect(responses).toContain(200);
    if (browserName === 'chromium') await expect(page.locator('#viewport canvas')).toBeVisible();
    await expect(page.locator('#stat-cells')).toHaveText('121');
    const before = await download(page, 'body');
    await page.locator('#language [lang="' + other + '"]').click();
    await localized(page, other);
    expect(new URL(page.url()).search).toBe('?analytics=off');
    expect((await download(page, 'body')).data.equals(before.data)).toBe(true);
    await page.locator('.model-example img').scrollIntoViewIfNeeded();
    await expect.poll(() => page.locator('.model-example img').evaluate(node => node.naturalWidth)).toBe(1200);
  });
}

test('back and forward preserve the session, projection, import, invalid draft and recovery', async ({ page }) => {
  await page.goto('./?view=svg&analytics=off&private=discard#settings');
  await ready(page);
  await importFile(page, 'examples/v5/captured.json');
  const stl = await download(page, 'cartridge');
  await page.locator('#separated').check();
  await page.locator('#height').fill('0');
  await page.locator('#language [lang="es"]').click();
  expect(page.url()).toMatch(/\/killflash\/es\/\?analytics=off&view=svg#settings$/);
  for (const [step, lang] of ['es', 'en', 'es'].entries()) {
    if (step === 1) await page.goBack();
    if (step === 2) await page.goForward();
    await localized(page, lang);
    await expect(page.locator('#height')).toHaveValue('0');
    await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
    await expect(page.locator('#separated')).toBeChecked();
    await expect(page.locator('#undo')).toBeEnabled();
  }
  await page.locator('#undo').click();
  await ready(page);
  expect((await download(page, 'cartridge')).data.equals(stl.data)).toBe(true);
  await page.locator('#redo').click();
  await expect(page.locator('#local-work')).toHaveAttribute('data-state', 'saved');
  await page.reload();
  await ready(page);
  await page.locator('#language [lang="en"]').click();
  await page.locator('#resume-work').click();
  await expect(page.locator('#height')).toHaveValue('0');
  await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
});
