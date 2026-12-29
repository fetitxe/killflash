import { parse, serialize } from 'parse5';
import { createTranslator } from '../../src/i18n.js';
import { canonical, paths, languageFor } from '../../src/site.js';

function set(node, name, value) {
  const attr = node.attrs.find(a => a.name === name);
  if (attr) attr.value = value;
  else node.attrs.push({ name, value });
}

// Only leaf text and declared attributes are translated. HTML escaping and
// handling of void elements, SVG and script content belong to the HTML parser.
export function localize(html, language) {
  const t = createTranslator(language);
  const document = parse(html);
  const prefix = paths[language] ? '../' : './';
  function visit(node) {
    if (node.tagName) {
      const attrs = Object.fromEntries(node.attrs.map(a => [a.name, a.value]));
      const key = attrs['data-i18n'] || attrs['data-initial'];
      if (key) {
        if (node.childNodes.some(child => child.tagName)) throw new Error('Expected leaf at ' + key);
        node.childNodes = [{ nodeName: '#text', value: t(key), parentNode: node }];
      }
      for (const binding of attrs['data-i18n-attrs']?.split(' ') ?? []) {
        const [name, id] = binding.split(':');
        set(node, name, t(id));
      }
      if (node.tagName === 'html') set(node, 'lang', language);
      if (attrs.rel === 'canonical') set(node, 'href', canonical(language));
      if (attrs.rel === 'alternate') set(node, 'href', canonical(attrs.hreflang === 'x-default' ? 'en' : attrs.hreflang));
      if (attrs.property === 'og:url') set(node, 'content', canonical(language));
      if (node.tagName === 'a' && attrs.hreflang) {
        set(node, 'href', prefix + paths[attrs.hreflang]);
        set(node, 'aria-current', language === attrs.hreflang ? 'page' : 'false');
      }
      if (attrs.src?.startsWith('./')) set(node, 'src', prefix + attrs.src.slice(2));
      if (node.tagName === 'link' && attrs.href?.startsWith('./')) set(node, 'href', prefix + attrs.href.slice(2));
    }
    node.childNodes?.forEach(visit);
  }
  visit(document);
  return serialize(document);
}

export function sitemap() {
  const entries = Object.keys(paths).map(lang => '  <url><loc>' + canonical(lang) + '</loc></url>');
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries, '</urlset>', ''].join('\n');
}

export function localizedPages() {
  return {
    name: 'killflash-pages',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (/^\/es\/(index\.html)?(\?|$)/.test(request.url)) request.url = request.url.replace(/^\/es\/(index\.html)?/, '/index.html');
        next();
      });
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (ctx.server) return localize(html, languageFor((ctx.originalUrl ?? ctx.path).split('?')[0]));
      },
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const page = bundle['index.html'];
        if (!page) return;
        const template = String(page.source);
        page.source = localize(template, 'en');
        this.emitFile({ type: 'asset', fileName: 'es/index.html', source: localize(template, 'es') });
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap() });
      },
    },
  };
}
