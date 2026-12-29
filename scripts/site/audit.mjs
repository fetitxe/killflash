import { parse } from 'parse5';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { canonical, site, paths } from '../../src/site.js';
import { createTranslator } from '../../src/i18n.js';
import { sitemap } from './pages.mjs';

const baseline = process.argv.includes('--baseline');
const commit = '0b82b19f77de980b9d45e06009471b39977315b2';
const source = path => execFileSync('git', ['show', commit + ':' + path], { encoding: 'utf8' });
const read = path => readFileSync('dist/' + path, 'utf8');
const original = baseline ? source('index.html') : null;
if (baseline) {
  const tree = execFileSync('git', ['ls-tree', '-r', '--name-only', commit], { encoding: 'utf8' }).split('\n');
  console.log(JSON.stringify({ commit, version: JSON.parse(source('package.json')).version,
    entries: tree.filter(path => /^(public\/)?((en|es)\/)?(index\.html|sitemap\.xml|robots\.txt)$/.test(path)),
  }));
}
function inspect(html) {
  const elements = [];
  function visit(node) {
    if (node.tagName) elements.push({ tag: node.tagName,
      ...Object.fromEntries(node.attrs.map(a => [a.name, a.value])),
      text: node.childNodes.filter(child => child.nodeName === '#text').map(child => child.value).join('').trim() });
    node.childNodes?.forEach(visit);
  }
  visit(parse(html));
  return elements;
}
for (const language of baseline ? ['es'] : Object.keys(paths)) {
  const file = (baseline ? '' : paths[language]) + 'index.html';
  const all = inspect(original ?? read(file));
  const tag = name => all.filter(el => el.tag === name);
  const links = type => tag('link').filter(el => el.rel === type);
  const info = {
    file, lang: tag('html')[0].lang, titles: tag('title').map(el => el.text), headings: tag('h1').map(el => el.text),
    descriptions: tag('meta').filter(el => el.name === 'description').map(el => el.content),
    canonical: links('canonical').map(el => el.href), alternates: links('alternate').map(el => [el.hreflang, el.href]),
    languages: tag('a').filter(el => el.hreflang).map(el => [el.hreflang, el.href]),
    robots: tag('meta').filter(el => el.name === 'robots').map(el => el.content),
    images: tag('img').map(el => el.src),
  };
  console.log(JSON.stringify({ commit: baseline ? commit : undefined, ...info }, null, 2));
  if (baseline) continue;
  const t = createTranslator(language);
  assert.equal(info.lang, language);
  assert.deepEqual(info.titles, [t('ui.title')]);
  assert.deepEqual(info.headings, [t('ui.heading')]);
  assert.deepEqual(info.descriptions, [t('ui.description')]);
  assert.deepEqual(info.canonical, [canonical(language)]);
  assert.deepEqual(info.alternates, [['en', site], ['es', site + 'es/'], ['x-default', site]]);
  assert.deepEqual(info.languages.map(([lang, href]) => [lang, new URL(href, canonical(language)).href]).sort(),
    [['en', site], ['es', site + 'es/']]);
  assert.ok(!info.robots.some(value => /noindex/i.test(value)));
  for (const el of [...tag('img'), ...tag('script'), ...tag('link').filter(el => ['icon', 'stylesheet', 'modulepreload'].includes(el.rel))]) {
    const url = new URL(el.src ?? el.href, canonical(language));
    assert.ok(url.href.startsWith(site) && existsSync('dist/' + url.href.slice(site.length)), url.href);
  }
  for (const el of all) {
    const key = el['data-i18n'] ?? el['data-initial'];
    if (key) assert.equal(el.text, t(key), key);
    for (const entry of el['data-i18n-attrs']?.split(' ') ?? []) {
      const [name, id] = entry.split(':');
      assert.equal(el[name], t(id), id);
    }
  }
  const image = tag('img').find(el => el.src.endsWith('killflash.jpg'));
  assert.equal(image.alt, t('ui.sampleAlt'));
  assert.equal(tag('meta').find(el => el.property === 'og:image').content, new URL(image.src, canonical(language)).href);
}
if (!baseline) {
  assert.equal(read('sitemap.xml'), sitemap());
  assert.deepEqual([...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]), [site, site + 'es/']);
  console.log('Both localized pages and sitemap verified');
}
