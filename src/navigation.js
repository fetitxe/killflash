import { canonical, destination, languageFor } from './site.js';
import { getLanguage, setLanguage, translatePage } from './i18n.js';

export function setupLanguages(storage, refresh) {
  const menu = document.getElementById('language');
  const links = [...menu.querySelectorAll('a[hreflang]')];
  // Relative assets must keep their original base after pushState, even with lazy loading.
  for (const asset of document.querySelectorAll('img[src], link[rel="icon"]')) {
    const attribute = asset.tagName === 'IMG' ? 'src' : 'href';
    asset.setAttribute(attribute, new URL(asset.getAttribute(attribute), location.href).href);
  }
  function update(initial = false) {
    const language = languageFor(location.pathname);
    if (!initial && language === getLanguage()) return;
    setLanguage(language, initial ? undefined : storage);
    translatePage();
    for (const link of links) {
      link.href = destination(location.href, link.hreflang).href;
      link.setAttribute('aria-current', link.hreflang === language ? 'page' : 'false');
    }
    document.querySelector('.brand').href = destination(location.href, language).href.split('#')[0];
    document.querySelector('link[rel="canonical"]').href = canonical(language);
    document.querySelector('meta[property="og:url"]').content = canonical(language);
    if (!initial) refresh();
  }
  update(true);
  menu.addEventListener('click', event => {
    const link = event.target.closest('a[hreflang]');
    if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    if (link.hreflang === getLanguage()) return;
    history.pushState(null, '', destination(location.href, link.hreflang));
    update();
  });
  window.addEventListener('popstate', () => update());
}
