export const site = 'https://fetitxe.github.io/killflash/';
export const paths = { en: '', es: 'es/' };
export const canonical = language => site + paths[language];
export const languageFor = pathname => /\/es\/(index\.html)?$/.test(pathname) ? 'es' : 'en';

// Keep the subdirectory local to this installation. Only carry supported UI flags.
export function destination(location, language) {
  const page = new URL(location);
  const target = new URL((languageFor(page.pathname) === 'es' ? '../' : './') + paths[language], page);
  if (page.searchParams.getAll('analytics').includes('off')) target.searchParams.set('analytics', 'off');
  if (page.searchParams.get('view') === 'svg') target.searchParams.set('view', 'svg');
  if (['#settings', '#preview', '#downloads'].includes(page.hash)) target.hash = page.hash;
  return target;
}
