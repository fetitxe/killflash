import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { localize, sitemap } from '../scripts/site/pages.mjs';
import { canonical, destination, languageFor, paths, site } from '../src/site.js';
import { createTranslator } from '../src/i18n.js';
import { shouldTrack } from '../src/analytics.js';

const template = readFileSync('index.html', 'utf8');

test('localized documents share one template and two clean, reciprocal destinations', () => {
  for (const language of Object.keys(paths)) {
    const html = localize(template, language);
    const t = createTranslator(language);
    assert.ok(html.includes('<html lang="' + language + '">'));
    assert.ok(html.includes('>' + t('ui.title') + '</title>'));
    assert.ok(html.includes('>' + t('ui.heading') + '</h1>'));
    assert.ok(html.includes('content="' + t('ui.description') + '"'));
    assert.ok(html.includes('rel="canonical" href="' + canonical(language) + '"'));
    assert.ok(html.includes('property="og:url" content="' + canonical(language) + '"'));
    assert.ok(html.includes('alt="' + t('ui.sampleAlt') + '"'));
    for (const alternate of ['en', 'es', 'x-default']) {
      const expected = alternate === 'es' ? site + 'es/' : site;
      assert.ok(html.includes('rel="alternate" hreflang="' + alternate + '" href="' + expected + '"'));
    }
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
    assert.equal((html.match(/<title\b/g) ?? []).length, 1);
  }
  assert.deepEqual([...sitemap().matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]), [site, site + 'es/']);
});

test('URL chooses the language and shares only permitted flags and anchors', () => {
  for (const prefix of [site, 'http://localhost:5173/', 'http://localhost:4177/another/']) {
    for (const lang of ['en', 'es']) for (const index of ['', 'index.html']) {
      const input = prefix + paths[lang] + index + '?analytics=on&analytics=off&view=svg&note=test#preview';
      assert.equal(languageFor(new URL(input).pathname), lang);
      for (const to of ['en', 'es']) assert.equal(destination(input, to).href,
        prefix + paths[to] + '?analytics=off&view=svg#preview');
      assert.equal(destination(input.replace('#preview', '#private'), 'en').hash, '');
    }
  }
});

test('both public language routes honor opt-out, DNT and GPC', () => {
  for (const lang of ['en', 'es']) for (const index of ['', 'index.html']) {
    const location = new URL(canonical(lang) + index);
    const ctx = { location, production: true };
    assert.equal(shouldTrack(ctx), true);
    assert.equal(shouldTrack({ ...ctx, navigator: { doNotTrack: '1' } }), false);
    assert.equal(shouldTrack({ ...ctx, navigator: { globalPrivacyControl: true } }), false);
    location.search = '?analytics=on&analytics=off';
    assert.equal(shouldTrack(ctx), false);
  }
  for (const extra of ['en/', 'es/copy/', 'es/params', 'settings']) {
    assert.equal(shouldTrack({ location: new URL(site + extra), production: true }), false);
  }
});
