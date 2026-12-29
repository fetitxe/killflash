import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { preview } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const compare = process.argv.includes('--compare');
const cycles = compare ? 6 : 100;
const outDir = process.argv.find(arg => arg.startsWith('--build='))?.slice(8) || 'dist';
const server = await preview({ build: { outDir }, base: '/killflash/',
  preview: { host: '127.0.0.1', port: 4198, open: false } });
let browser;
try {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL, headless: true,
    args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const client = await page.context().newCDPSession(page);
  const errors = [], memory = [], workers = new Set(), timings = { edits: [], imports: [], angles: [] };
  let started = 0;
  page.on('pageerror', e => { errors.push(e.message); console.error(e); });
  page.on('worker', w => {
    started++;
    workers.add(w);
    w.on('close', () => workers.delete(w));
  });
  await page.addInitScript(() => {
    window.draws = 0;
    const gl = WebGL2RenderingContext.prototype, clear = gl.clear;
    gl.clear = function (...args) { window.draws++; return clear.apply(this, args); };
  });
  const root = server.resolvedUrls.local[0];
  const ready = () => page.waitForFunction(() => !document.getElementById('download').disabled);
  const click = selector => page.locator(selector).evaluate(node => node.click());
  const input = (selector, value) => page.locator(selector).evaluate((node, v) => {
    node.value = v;
    node.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  const mapReady = () => page.waitForFunction(() => document.querySelector('#opt-map svg') !== null);
  const draws = () => page.evaluate(() => window.draws);
  async function checkRedraw(interact) {
    const before = await draws();
    await interact();
    await page.waitForFunction(previous => window.draws > previous, before);
  }
  async function snapshot(step) {
    await client.send('HeapProfiler.collectGarbage');
    const heap = await client.send('Runtime.getHeapUsage');
    const dom = await client.send('Memory.getDOMCounters');
    const data = { step, heapMiB: +(heap.usedSize / 1048576).toFixed(2), nodes: dom.nodes, workers: workers.size };
    memory.push(data);
    console.log(data);
  }
  async function edit(height) {
    const blocked = await page.evaluate(h => {
      const form = document.getElementById('parameters');
      form.elements.height.value = h;
      form.elements.height.dispatchEvent(new Event('input', { bubbles: true }));
      const locked = !document.querySelector('[data-export]:enabled');
      form.requestSubmit();
      return locked;
    }, height);
    assert.ok(blocked);
  }
  await page.goto(root);
  await ready();
  const version = (await page.locator('footer').innerText()).match(/v[\d.]+/)[0];
  assert.equal(await page.locator('#viewport canvas').count(), 1);
  await page.waitForTimeout(500);
  const frames = await draws();
  assert.ok(frames > 0);
  await page.waitForTimeout(1000);
  const idle = await draws() - frames;
  console.log(version, 'idle draws/s', idle);
  if (!compare) assert.equal(idle, 0);
  await snapshot('start');
  for (let i = 1; i <= cycles; i++) {
    const start = performance.now();
    await edit(6 + (i % 5));
    await ready();
    assert.equal(parseFloat(await page.locator('#stat-height').textContent()), 6 + (i % 5));
    timings.edits.push(performance.now() - start);
    if (!(i % 25)) await snapshot('edits ' + i);
  }
  const examples = ['captured', 'thread-insert-plug', 'cartridge-sleeve-retainer',
    'cartridge-slotted-visor', 'insert-cone', 'thread-cone-visor'];
  for (let i = 1; i <= cycles; i++) {
    // Finish on the same threaded model in both runs.
    const example = examples.at(((i - cycles) % examples.length) - 1);
    const start = performance.now();
    await page.setInputFiles('#import-config', 'examples/v5/' + example + '.json');
    await ready();
    timings.imports.push(performance.now() - start);
    if (!(i % 25)) await snapshot('imports ' + i);
  }
  await click('#optics');
  await mapReady();
  for (let i = 1; i <= cycles; i++) {
    const start = performance.now();
    await input('#opt-angle', 6 + (i % 6));
    await mapReady();
    timings.angles.push(performance.now() - start);
    if (!(i % 25)) await snapshot('angles ' + i);
  }
  const net = await page.locator('#opt-net').textContent();
  await click('#opt-report summary');
  await page.waitForSelector('#opt-values dl', { state: 'attached' });
  assert.equal(await page.locator('#opt-net').textContent(), net);
  await click('#opt-curve summary');
  await page.waitForSelector('#opt-plot svg', { state: 'attached' });
  assert.equal(await page.locator('#opt-plot tbody tr').count(), 17);
  await click('[data-view="perspective"]');
  if (!compare) {
    await page.waitForTimeout(250);
    const canvas = page.locator('#viewport canvas');
    await checkRedraw(() => canvas.press('+'));
    for (const selector of ['#wireframe', '#separated', '#show-cartridge', '#show-cartridge', '#wireframe'])
      await checkRedraw(() => click(selector));
    await click('#inspect');
    await checkRedraw(() => click('[data-view="top"]'));
    await page.waitForTimeout(300);
    const stopped = await draws();
    await page.waitForTimeout(500);
    assert.equal(await draws(), stopped);
    for (let i = 0; i < 10; i++) await edit(7 + i / 10);
    await edit(-1);
    await page.waitForTimeout(900);
    assert.equal(await page.locator('[data-export]:enabled').count(), 0);
    await edit(8);
    await ready();
    for (const action of ['config', 'body', 'all', 'coupon']) {
      const [download] = await Promise.all([page.waitForEvent('download'), click('[data-export="' + action + '"]')]);
      assert.equal(await download.failure(), null);
      await download.delete();
    }
    await page.setViewportSize({ width: 390, height: 844 });
    if (await page.locator('#language a').count()) await page.locator('#language a[lang="es"]').click();
    else await page.locator('#language').selectOption('en');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.evaluate(() => {
      const gl = document.querySelector('#viewport canvas').getContext('webgl2');
      gl.getExtension('WEBGL_lose_context').loseContext();
    });
    await page.waitForSelector('.fallback-plan path', { state: 'attached' });
    await click('#optics');
    await mapReady();
    await snapshot('fallback');
    await page.goto(root + '?view=svg');
    await ready();
    await page.waitForSelector('.fallback-plan path', { state: 'attached' });
    await click('#reset-parameters');
    await ready();
  }
  await snapshot('end');
  assert.deepEqual(errors, []);
  const summary = Object.fromEntries(Object.entries(timings).map(([key, values]) => {
    const sorted = [...values].sort((a, b) => a - b);
    const at = p => Math.round(sorted[Math.ceil(cycles * p) - 1]);
    return [key, { p50: at(.5), p95: at(.95) }];
  }));
  console.table(summary);
  console.log('Workers started:', started);
  const report = { version, browser: browser.version(), cycles, idle, memory, started, summary, timings };
  mkdirSync('artifacts', { recursive: true });
  writeFileSync('artifacts/stress-' + version + '-' + cycles + '.json', JSON.stringify(report, null, 2));
} finally {
  await browser?.close();
  await server.close();
}
