import { test as base, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

export const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', request => {
      if (/^https?:/.test(request.url()) && !request.url().startsWith(baseURL)) errors.push(request.url());
    });
    await use(page);
    expect(errors).toEqual([]);
  },
});
export { expect };

export async function ready(page) {
  await expect(page.locator('#download')).toBeEnabled();
  await expect(page.locator('#status')).not.toBeEmpty();
}

export async function openApp(page, suffix = '') {
  await page.goto('./es/' + suffix);
  await ready(page);
  await expect(page.locator('#stat-cells')).toHaveText('121');
}

export async function importFile(page, file) {
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#choose-config').click();
  await (await chooser).setFiles(file);
  await ready(page);
}

export async function accessibility(page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map(v => ({
    rule: v.id, impact: v.impact, targets: v.nodes.map(n => n.target),
    reason: v.nodes[0].failureSummary,
  }))).toEqual([]);
}

export async function fits(page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
}

export async function visibleFocus(page) {
  // A control can be inside the viewport but covered by a sticky panel.
  await expect.poll(() => page.evaluate(() => {
    const node = document.activeElement;
    const rect = node.getBoundingClientRect();
    const x = rect.x + rect.width / 2;
    const ys = [rect.top + 3, rect.top + rect.height / 2, rect.bottom - 3];
    for (const y of ys) {
      const cover = document.elementFromPoint(x, y);
      if (!cover || !node.contains(cover)) return {
        focus: node.id || node.name || node.textContent.slice(0, 40), y, x,
        cover: cover?.id || cover?.tagName || 'off screen',
      };
    }
    return true;
  }), { timeout: 3000 }).toBe(true);
}
