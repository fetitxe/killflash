import es from './locales/es.js';
import en from './locales/en.js';

export const dictionaries = { es, en };
export const LANGUAGE_KEY = 'killflash.language';
export const resolveLanguage = value => Object.hasOwn(dictionaries, value) ? value : 'es';
let language = 'es';
export const getLanguage = () => language;

export function readLanguage(storage) {
  try { return resolveLanguage(storage?.getItem(LANGUAGE_KEY)); }
  catch { return 'es'; }
}
export function setLanguage(value, storage) {
  language = resolveLanguage(value);
  try { storage?.setItem(LANGUAGE_KEY, language); } catch { /* Storage can be disabled. */ }
  return language;
}
export function formatNumber(value, digits = 2, locale = language) {
  return new Intl.NumberFormat(resolveLanguage(locale), { maximumFractionDigits: digits }).format(value);
}
export function translate(locale, key, params = {}) {
  const dict = dictionaries[resolveLanguage(locale)];
  const template = dict[key] ?? es[key];
  if (template === undefined) throw new Error(`Missing translation: ${key}`);
  const values = { ...params };
  if (Object.hasOwn(dict, `field.${values.field}`)) values.field = dict[`field.${values.field}`];
  if (Object.hasOwn(dict, values.piece)) values.piece = dict[values.piece];
  return template.replace(/\{(\w+)\}/g, (_, name) => {
    if (!Object.hasOwn(values, name)) throw new Error(`Missing value ${name}: ${key}`);
    return typeof values[name] === 'number' ? formatNumber(values[name], 6, locale) : String(values[name]);
  });
}
export const t = (key, params) => translate(language, key, params);
export const createTranslator = locale => (key, params) => translate(locale, key, params);
export function errorMessage(error, locale = language) {
  if (error?.code === 'error.import' && error.cause) return translate(locale, 'error.import', { detail: errorMessage(error.cause, locale) });
  return translate(locale, Object.hasOwn(es, error?.code) ? error.code : 'error.generation', error?.params);
}
export function translatePage(root = document) {
  root.documentElement.lang = language;
  for (const node of root.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
  for (const node of root.querySelectorAll('[data-i18n-attrs]')) {
    for (const entry of node.dataset.i18nAttrs.split(' ')) {
      const [attribute, key] = entry.split(':'); node.setAttribute(attribute, t(key));
    }
  }
}
