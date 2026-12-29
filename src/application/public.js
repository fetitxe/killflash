/** @import { Download } from './ports.js' */
/** @import { Mode } from '../domain/contracts.js' */
/** @typedef {'configuration'|'geometry'|'timeout'|'worker'|'import'} Category */
/** @typedef {{mode:Mode, kind:Download['kind'], format:'stl'|'json'|'zip'}} Started */
/** @typedef {{name:'model_initial'|'model_generated', data:{mode:Mode}}
 * | {name:'download_started', data:Started}
 * | {name:'generation_error', data:{mode:Mode,category:Category}}} Usage */

const modes = new Set(['insert', 'outer', 'sleeve', 'slotted']);
const categories = new Set(['configuration', 'geometry', 'timeout', 'worker', 'import']);
/** @type {Record<Download['kind'], readonly Started['format'][]>} */
const formats = {
  body: ['stl'], sleeve: ['stl'], cartridge: ['stl'], retainer: ['stl'],
  assembly: ['zip'], coupon: ['stl', 'zip'], config: ['json'],
};

/** @param {Mode} mode @param {Pick<Download, 'type'|'kind'>} file @returns {Started} */
export function downloadEvent(mode, file) {
  const format = file.type === 'model/stl' ? 'stl' : file.type === 'application/zip' ? 'zip' : 'json';
  return { mode, kind: file.kind, format };
}

/** Keep all measurements on this side of the event boundary.
 * @param {(event:Usage) => void} emit
 */
export function usageEvents(emit) {
  const generated = new Set(), errors = new Set();
  return {
    /** @param {{mode:Mode} & Record<string,unknown>} parameters @param {{initial?:boolean}} [options] */
    generated(parameters, { initial = false } = {}) {
      if (!modes.has(parameters?.mode)) return;
      const key = JSON.stringify(Object.keys(parameters).sort().map(k => [k, parameters[k]]));
      if (generated.has(key)) return;
      generated.add(key);
      emit({ name: initial ? 'model_initial' : 'model_generated', data: { mode: parameters.mode } });
    },
    /** @param {Started} input */
    download({ mode, kind, format }) {
      if (modes.has(mode) && Object.hasOwn(formats, kind) && formats[kind].includes(format))
        emit({ name: 'download_started', data: { mode, kind, format } });
    },
    /** @param {Category} category @param {Mode} mode */
    error(category, mode) {
      if (!categories.has(category) || !modes.has(mode)) return;
      const key = category + ':' + mode;
      if (errors.has(key)) return;
      errors.add(key);
      emit({ name: 'generation_error', data: { mode, category } });
    },
  };
}

/** @param {unknown} formId */
export function contactAddress(formId) {
  return typeof formId === 'string' && /^[a-zA-Z0-9_-]+$/.test(formId)
    ? 'https://tally.so/r/' + formId + '?project=killflash' : null;
}
