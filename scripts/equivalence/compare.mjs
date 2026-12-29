// Walk in both directions so that removed fields, cases and files fail too.
export function differences(before, after, { identity = false } = {}) {
  const changes = [];
  function visit(a, b, path) {
    if (Object.is(a, b)) return;
    if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
      for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
        const expected = identity && path.length === 4 && path[0] === 'models' && path[2] === 'files'
          && key === 'raw' && a.type === 'application/zip' ? a.updated : a[key];
        visit(expected, b[key], [...path, key]);
      }
    } else {
      changes.push({ path, expected: a, actual: b });
    }
  }
  visit(before, after, []);
  return changes;
}
