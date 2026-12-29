/** @typedef {Readonly<Record<string, string>>} Dictionary */
/** @typedef {'es'|'en'} Language */
/** @param {unknown} locale @returns {Language} */
export const resolveLanguage = locale => locale === 'en' ? 'en' : 'es';

/** @param {Language} language @param {number} value @param {number} digits */
export function numberIn(language, value, digits) {
  return new Intl.NumberFormat(language, { maximumFractionDigits: digits }).format(value);
}

/**
 * Bind a language explicitly. The active page, imported errors and package
 * notes may use different languages without changing the model or the DOM.
 * @param {Record<Language,Dictionary>} dictionaries
 * @param {Language} language
 * @returns {import('./measurements.js').Translate}
 */
export function translator(dictionaries, language) {
  const dict = dictionaries[language];
  return (key, params = {}) => {
    const template = dict[key] ?? dictionaries.es[key];
    if (template === undefined) throw new Error('Missing translation: ' + key);
    return template.replace(/\{(\w+)\}/g, (_, name) => {
      if (!Object.hasOwn(params, name)) throw new Error('Missing value ' + name + ': ' + key);
      const value = params[name];
      if (typeof value === 'number') return numberIn(language, value, 6);
      if (name === 'field') return dict['field.' + value] ?? String(value);
      if (name === 'piece' && typeof value === 'string' && Object.hasOwn(dict, value))
        return dict[value] ?? value;
      return String(value);
    });
  };
}
