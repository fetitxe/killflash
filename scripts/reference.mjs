import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { AXES, matrixDefaults, resolveMatrix } from '../src/matrix.js';

export function* references() {
  const options = { ...AXES, oRingCount: ['none', 'one', 'two'] };
  const rows = Object.entries(options).reduce((a, [key, values]) =>
    a.flatMap(row => values.map(v => ({ ...row, [key]: v }))), [{}]);
  for (const row of rows) {
    try { resolveMatrix(row); }
    catch (error) { if (error.code?.startsWith('error.')) continue; throw error; }
    yield { id: Object.values(row).join('/'), config: matrixDefaults(row) };
  }
}

// A fixed, reviewable digest per configuration, independent of timings and
// iteration order. Older benchmark reports remain valid comparison inputs.
export function manifest(rows) {
  const result = {};
  for (const { id, signatures: { stl, json, optics } } of rows) {
    if (Object.hasOwn(result, id)) throw new Error('Duplicate configuration ' + id);
    result[id] = createHash('sha256').update(JSON.stringify([stl, json, optics])).digest('hex');
  }
  return result;
}

export function verify(rows, source) {
  const reference = JSON.parse(readFileSync(source, 'utf8'));
  const expected = reference.rows ? manifest(reference.rows) : reference;
  const actual = manifest(rows);
  const changes = [...new Set([...Object.keys(expected), ...Object.keys(actual)])]
    .filter(id => expected[id] !== actual[id]);
  if (changes.length) throw new Error('STL / JSON / optics regression\n' + changes.join('\n'));
  console.log('Identical STL, JSON and optical results:', rows.length);
}
