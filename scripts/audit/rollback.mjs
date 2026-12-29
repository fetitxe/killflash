import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { snapshots } from './trees.mjs';

const digest = data => createHash('sha256').update(data).digest('hex');
const publicBase = 'dd772f7a20639c01deaad2e00c9c98df9f2e793b';
const origin = 'http://127.0.0.1:4194/killflash/';
const version = 'v3.6.0';
const options = { base: '/killflash/', preview: { host: '127.0.0.1', port: 4194, strictPort: true, open: false } };

async function download(page, kind) {
  const wait = page.waitForEvent('download');
  await page.locator('[data-export="' + kind + '"]').click();
  const file = await wait;
  const buffer = readFileSync(await file.path());
  await file.delete();
  return { name: file.suggestedFilename(), buffer };
}

await snapshots('rollback', async ({ candidate, baseline, snapshot }) => {
  const roots = { candidate, publicBase: snapshot('published', publicBase), [version]: baseline };
  for (const cwd of Object.values(roots)) {
    execFileSync(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'build'], { cwd, stdio: 'inherit' });
  }
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const errors = [], stages = [];
  let server;
  try {
    const page = await browser.newPage({ locale: 'es-ES', serviceWorkers: 'block' });
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (!r.ok()) errors.push(r.status() + ' ' + r.url()); });
    await page.route('**/*', route => {
      if (route.request().url().startsWith(origin)) return route.continue();
      errors.push(route.request().url());
      return route.abort();
    });
    let config = readFileSync('examples/v5/cartridge-sleeve-retainer.json');
    for (const label of ['candidate', 'publicBase', version, 'candidate']) {
      const root = roots[label];
      const assets = readdirSync(join(root, 'dist/assets'));
      const workers = [];
      const record = worker => workers.push(basename(worker.url()));
      page.on('worker', record);
      server = await preview({ ...options, root });
      await page.goto(origin);
      await page.waitForSelector('#download:enabled');
      await page.setInputFiles('#import-config', { name: 'design.json', mimeType: 'application/json', buffer: config });
      await page.waitForSelector('#download:enabled');
      const files = {};
      for (const key of ['config', 'body', 'cartridge', 'retainer', 'sleeve']) {
        const { name, buffer } = await download(page, key);
        if (key === 'config') {
          assert.equal(JSON.parse(buffer).schemaVersion, 5);
          config = buffer;
        } else {
          assert.ok(buffer.length > 84);
          assert.equal(buffer.length, 84 + 50 * buffer.readUInt32LE(80));
        }
        files[key] = { name, hash: digest(buffer) };
      }
      await page.locator('#optics').click();
      await page.waitForSelector('#opt-map svg', { state: 'attached' });
      const optical = await page.locator('#opt-net').textContent();
      assert.ok(/\d/.test(optical));
      page.off('worker', record);
      for (const id of ['generator', 'optical']) assert.ok(workers.some(w => w.startsWith(id + '.worker-')), id);
      assert.ok(workers.every(w => assets.includes(w)), 'Mixed releases');
      const result = { files, optical };
      if (stages.length) assert.deepEqual(result, stages[0].result);
      stages.push({ label, workers, result });
      console.log(label, workers, optical);
      await server.close();
      server = undefined;
    }
    assert.deepEqual(errors, []);
    return { publicBase, stages };
  } finally {
    await browser.close();
    await server?.close();
  }
})
