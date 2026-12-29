import { encodeZIP as pack } from './io/zip.js';
const encoder = new TextEncoder();
export const encodeZIP = files => pack(files, text => encoder.encode(text));
