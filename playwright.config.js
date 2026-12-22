import { defineConfig } from '@playwright/test';

const origin = 'http://127.0.0.1:' + (process.env.PLAYWRIGHT_PORT || 4191) + '/killflash/';
export default defineConfig({
  testDir: './browser',
  outputDir: 'artifacts/browser',
  reporter: [['list'], ['html', { outputFolder: 'artifacts/browser-report', open: 'never' }]],
  timeout: 90000,
  expect: { timeout: 30000 },
  workers: 2,
  forbidOnly: true,
  updateSnapshots: 'none',
  snapshotPathTemplate: '{testDir}/references/{arg}{ext}',
  use: {
    baseURL: origin, viewport: { width: 1366, height: 768 },
    actionTimeout: 10000, locale: 'es-ES',
    screenshot: 'only-on-failure', trace: 'retain-on-failure',
  },
  globalSetup: './browser/server.js',
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', launchOptions: { args: ['--enable-unsafe-swiftshader'] } } },
    { name: 'firefox', testIgnore: /visual\.spec\.js$/, use: { browserName: 'firefox' } },
    { name: 'webkit', testIgnore: /visual\.spec\.js$/, use: { browserName: 'webkit' } },
  ],
});
