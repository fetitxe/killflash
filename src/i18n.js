import { translator, resolveLanguage, numberIn } from './ui/language.js';
export { resolveLanguage };
import es from './locales/es.js';
import en from './locales/en.js';

export const dictionaries = { es, en };
export const LANGUAGE_KEY = 'killflash.language';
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
  return numberIn(resolveLanguage(locale), value, digits);
}
const translations = { es: translator(dictionaries, 'es'), en: translator(dictionaries, 'en') };
export const createTranslator = (locale = language) => translations[resolveLanguage(locale)];
export const translate = (locale, key, params) => createTranslator(locale)(key, params);
export const t = (key, params) => translations[language](key, params);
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
