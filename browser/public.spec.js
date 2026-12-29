import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { ready } from './app.js';
import { download } from './downloads.js';

// The published hostname is needed to exercise the production-only gate.
// Resolve every request from dist or the in-memory tracker. Never continue
// a route to the network, even on a missing asset.
test.use({ serviceWorkers: 'block' });

async function publicPreview(page, blocked, language = 'es', disable = false) {
  // Firefox rejects offline navigations before dispatching the route handler.
  if (page.context().browser()?.browserType().name() !== 'firefox') await page.context().setOffline(true);
  const origin = 'https://fetitxe.github.io/killflash/';
  const assets = new Set(['assets', 'brand', 'images'].flatMap(dir =>
    readdirSync('dist/' + dir).map(file => dir + '/' + file)));
  const failures = [];
  let requests = 0;
  page.on('pageerror', e => failures.push(e.message));
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.href === 'https://cloud.umami.is/script.js') {
      requests++;
      if (blocked) return route.abort();
      return route.fulfill({ contentType: 'text/javascript', body:
        'window.events = []; window.umami = {track: event => window.events.push(event)};' });
    }
    const address = url.origin + url.pathname;
    if (address === origin) return route.fulfill({ path: 'dist/index.html' });
    if (address === origin + 'es/') return route.fulfill({ path: 'dist/es/index.html' });
    const asset = address.slice(origin.length);
    if (address.startsWith(origin) && assets.has(asset)) return route.fulfill({ path: 'dist/' + asset });
    failures.push(address);
    return route.abort();
  });
  await page.goto(origin + (language === 'es' ? 'es/' : '') + '?view=svg&private=example' + (disable ? '&analytics=off' : '') + '#test');
  await ready(page);
  await expect.poll(() => requests).toBe(disable ? 0 : 1);
  return failures;
}

test('library names, previews, parameters and backups stay out of analytics', async ({ page }) => {
  const failures = await publicPreview(page, false);
  await page.locator('#open-library').click();
  await page.locator('#design-name').fill('Private design');
  await page.locator('#save-design').click();
  await expect(page.locator('#library article')).toHaveCount(1);
  const event = page.waitForEvent('download');
  await page.locator('#library-backup').click();
  await (await event).delete();
  const events = await page.evaluate(() => window.events);
  expect(events.map(e => e.name || 'pageview')).toEqual(['pageview', 'model_initial']);
  expect(events[1].data).toEqual({ mode: 'insert' });
  expect(failures).toEqual([]);
});

test('published build keeps support and contact links and sends only the expected usage events', async ({ page }) => {
  const failures = await publicPreview(page, false);
  await expect(page.locator('#contact')).toHaveAttribute('href', 'https://tally.so/r/laA4rk?project=killflash');
  await expect(page.locator('a[href="https://ko-fi.com/alphawolves"]')).toHaveCount(2);
  expect(readFileSync('.github/FUNDING.yml', 'utf8').trim()).toBe('ko_fi: alphawolves');
  await expect(page.locator('footer a[href="https://github.com/fetitxe/killflash"]')).toHaveCount(1);
  await page.locator('#height').fill('7.25');
  await page.locator('#height').press('Enter');
  await ready(page);
  await page.locator('#language a[lang="en"]').click();
  const json = await download(page, 'config');
  expect(JSON.parse(json.data.toString('utf8')).grid.height).toBe(7.25);
  const events = await page.evaluate(() => window.events);
  expect(events.map(e => e.name || 'pageview')).toEqual(['pageview', 'model_initial', 'model_generated', 'download_started']);
  expect(events[3].data).toEqual({ mode: 'insert', format: 'json', kind: 'config' });
  expect(events.map(e => e.language)).toEqual(['es', 'es', 'es', 'en']);
  expect(events[1].data).toEqual({ mode: 'insert' });
  expect(events[2].data).toEqual({ mode: 'insert' });
  for (const event of events) {
    expect(event.url).toBe(event.language === 'es' ? '/killflash/es/' : '/killflash/');
    expect(event.referrer).toBe('');
    expect(event.title).toBe('Killflash · ALPHA WOLVES TACTICAL');
  }
  expect(failures).toEqual([]);
});

test('local recovery never sends a design or counts restoration as a new generation', async ({ page }) => {
  const failures = await publicPreview(page, false);
  await page.locator('#height').fill('7.25');
  await ready(page);
  await expect(page.locator('#local-work')).toHaveAttribute('data-state', 'saved');
  await page.reload();
  await ready(page);
  await page.locator('#resume-work').click();
  await ready(page);
  await expect(page.locator('#height')).toHaveValue('7.25');
  const events = await page.evaluate(() => window.events);
  expect(events.map(e => e.name || 'pageview')).toEqual(['pageview', 'model_initial']);
  expect(events[1].data).toEqual({ mode: 'insert' });
  expect(failures).toEqual([]);
});

test('blocked metrics leave the editor and exports usable under the public path', async ({ page }) => {
  const failures = await publicPreview(page, true);
  await page.locator('#height').fill('0');
  await expect(page.locator('[data-export]:enabled')).toHaveCount(0);
  await page.locator('#height').fill('6');
  await page.locator('#height').press('Enter');
  await ready(page);
  const stl = await download(page, 'body');
  expect(stl.name).toMatch(/_body\.stl$/);
  expect(stl.data.length).toBe(84 + 50 * stl.data.readUInt32LE(80));
  expect(failures).toEqual([]);
});

test('English landing records one visit and assigns Spanish downloads to the clean Spanish URL', async ({ page }) => {
  const failures = await publicPreview(page, false, 'en');
  await page.locator('#language [lang="es"]').click();
  await page.goBack();
  await page.goForward();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await download(page, 'body');
  const events = await page.evaluate(() => window.events);
  expect(events.map(e => [e.name ?? 'pageview', e.url, e.language])).toEqual([
    ['pageview', '/killflash/', 'en'], ['model_initial', '/killflash/', 'en'],
    ['download_started', '/killflash/es/', 'es'],
  ]);
  expect(failures).toEqual([]);
});

test('analytics opt-out survives navigation and reload on the public origin', async ({ page }) => {
  const failures = await publicPreview(page, false, 'en', true);
  await page.locator('#language [lang="es"]').click();
  await page.reload();
  await ready(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('script[data-website-id]')).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get('analytics')).toBe('off');
  expect(failures).toEqual([]);
});
