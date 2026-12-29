import { saveDownload } from './adapters/download.js';
import { prepareDownload } from './io/exports.js';
import { packageNotes } from './model-text.js';
import { encodeZIP } from './zip.js';

const packaging = { notes: packageNotes, pack: encodeZIP };
export const exportFile = (model, action, language) => prepareDownload(model, action, language, packaging);

const browser = {
  anchor: () => document.createElement('a'),
  append: anchor => document.body.append(anchor),
  createURL: ({ data, type }) => URL.createObjectURL(new Blob([data], { type })),
  revoke: url => URL.revokeObjectURL(url),
  later: (callback, ms) => setTimeout(callback, ms),
};
export const saveFile = file => saveDownload(file, browser);
