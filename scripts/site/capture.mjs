// Capture the real default WebGL model in an isolated local preview.
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

const server = await preview({ base: '/killflash/', preview: { host: '127.0.0.1', port: 4198, strictPort: true } });
let browser;
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto('http://127.0.0.1:4198/killflash/?analytics=off');
  await page.waitForSelector('#download:enabled');
  assert.equal(await page.locator('#stat-cells').textContent(), '121');
  await page.addStyleTag({ content: `
    #viewport { position: fixed !important; inset: 0 auto auto 0 !important; width: 1200px !important;
      height: 630px !important; z-index: 9999; background: var(--alpha-carbon); }
  ` });
  const canvas = page.locator('#viewport canvas');
  await page.waitForFunction(() => document.querySelector('#viewport canvas')?.width === 1200);
  await canvas.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  mkdirSync('public/images', { recursive: true });
  await canvas.screenshot({ type: 'jpeg', quality: 91, path: 'public/images/killflash.jpg' });
} finally {
  await browser?.close();
  await server.close();
}
