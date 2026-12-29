import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { references } from './reference.mjs';
import { serializeConfig } from '../src/io/config.js';

const laps = Number(process.argv[2] ?? 10);
assert.ok(Number.isSafeInteger(laps) && laps > 0);
const designs = [...references()].map(({ config }) => JSON.stringify(serializeConfig(config)));
assert.equal(designs.length, 90);
const outDir = process.argv[3] ?? 'dist';
const server = await preview({ build: { outDir }, base: '/killflash/', preview: { host: '127.0.0.1', port: 4196, open: false } });
let browser;
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  const cdp = await page.context().newCDPSession(page);
  const workers = new Set(), errors = [], samples = [];
  let started = 0;
  page.on('pageerror', e => errors.push(e.message));
  page.on('worker', worker => {
    started++;
    workers.add(worker);
    worker.on('close', () => workers.delete(worker));
  });
  // Count WebGL objects at the API boundary, without keeping the objects alive.
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const gpu = window.gpu = {};
    for (const type of ['Buffer', 'VertexArray', 'Program', 'Texture', 'Framebuffer', 'Renderbuffer', 'Shader']) {
      const create = gl['create' + type], remove = gl['delete' + type];
      const owned = new WeakSet();
      const entry = gpu[type] = { created: 0, released: 0, live: 0, peak: 0 };
      gl['create' + type] = function (...args) {
        const item = create.apply(this, args);
        if (item) {
          owned.add(item);
          entry.created++;
          entry.peak = Math.max(entry.peak, ++entry.live);
        }
        return item;
      };
      gl['delete' + type] = function (item) {
        if (owned.delete(item)) { entry.released++; entry.live--; }
        return remove.call(this, item);
      };
    }
  });
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForSelector('#download:enabled');
  assert.equal(await page.locator('#viewport canvas').count(), 1);
  mkdirSync('artifacts', { recursive: true });
  const live = gpu => Object.fromEntries(Object.entries(gpu).map(([name, v]) => [name, v.live]));
  async function snapshot(step) {
    await cdp.send('HeapProfiler.collectGarbage');
    const heap = await cdp.send('Runtime.getHeapUsage');
    const dom = await cdp.send('Memory.getDOMCounters');
    const { gpu, contextLost } = await page.evaluate(() => ({ gpu: window.gpu, contextLost: window.closedContext ?? false }));
    // Context loss destroys all remaining objects together. Track these
    // separately so it cannot hide missed disposal of a model's buffers.
    for (const counts of Object.values(gpu)) {
      counts.releasedWithContext = contextLost ? counts.live : 0;
      counts.live -= counts.releasedWithContext;
    }
    const row = { step, heap: heap.usedSize, buffers: heap.backingStorageSize, nodes: dom.nodes,
      listeners: dom.jsEventListeners, workers: workers.size, started, contextLost, gpu };
    samples.push(row);
    console.log(step, row.heap, row.buffers, row.nodes, row.listeners, row.workers, live(gpu));
    writeFileSync('artifacts/browser-resources.json', JSON.stringify({ designs: designs.length, samples }, null, 2));
    assert.deepEqual(errors, []);
    return row;
  }
  for (let lap = 1; lap <= laps; lap++) {
    await page.evaluate(async rows => {
      const input = document.getElementById('import-config'), download = document.getElementById('download');
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      for (const [index, raw] of rows.entries()) {
        const file = new DataTransfer();
        file.items.add(new File([raw], 'model.json', { type: 'application/json' }));
        input.files = file.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        if (!download.disabled) throw Error('Stale download at ' + index);
        const start = performance.now();
        while (download.disabled) {
          if (performance.now() - start > 30000) throw Error(index + ' ' + document.getElementById('status').textContent);
          await frame();
        }
        // Render each replacement, including the final model of the lap.
        await frame();
        if (!document.querySelector('#viewport canvas')) throw Error('Lost WebGL at ' + index);
      }
    }, designs);
    const row = await snapshot(lap);
    assert.ok(row.gpu.Buffer.live > 0);
    assert.deepEqual(live(row.gpu), live(samples[0].gpu));
    assert.equal(row.workers, 1);
  }
  await page.evaluate(() => {
    const gl = document.querySelector('#viewport canvas').getContext('webgl2');
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
    window.closedContext = gl.isContextLost();
  });
  await page.waitForFunction(() => !document.querySelector('#viewport canvas'));
  const closed = await snapshot('closed');
  assert.equal(closed.workers, 0);
  assert.equal(closed.contextLost, true);
  for (const [name, counts] of Object.entries(closed.gpu)) {
    assert.equal(counts.live, 0, name);
    if (!['Texture', 'Framebuffer'].includes(name)) assert.equal(counts.created, counts.released, name);
  }
} finally {
  await browser?.close();
  await server.close();
}
