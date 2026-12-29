import assert from 'node:assert/strict';

// Instrument the binding boundary, independently of the application's scopes.
// Native methods always receive their original receiver and unwrapped operands.
// The only wrapped values are independently deletable handles.
export function trackNative(wasm, before = () => {}) {
  const targets = new WeakMap(), live = new Set();
  const stats = { allocated: 0, released: 0, peak: 0, duplicate: 0, stale: 0 };
  const names = new Map();
  function unwrap(arg) {
    const target = targets.get(arg);
    if (!target) return arg;
    if (!live.has(target)) {
      stats.stale++;
      throw Error('Read after release');
    }
    return target;
  }
  function call(name, fn, args) {
    before(name);
    const result = fn(...args.map(unwrap));
    if (typeof result?.delete !== 'function') return result;
    assert.ok(!live.has(result), 'Borrowed handle returned from ' + name);
    live.add(result);
    names.set(name, (names.get(name) ?? 0) + 1);
    stats.allocated++;
    stats.peak = Math.max(stats.peak, live.size);
    const proxy = new Proxy(result, {
      get(target, prop) {
        if (prop === 'delete') return () => {
          if (!live.delete(target)) {
            stats.duplicate++;
            throw Error('Duplicate release');
          }
          target.delete();
          stats.released++;
          // Simulate an exception after the binding has freed the handle.
          before('delete:' + name);
        };
        const value = target[prop];
        if (typeof value !== 'function') return value;
        return (...params) => {
          unwrap(proxy);
          return call(String(prop), value.bind(target), params);
        };
      },
    });
    targets.set(proxy, result);
    return proxy;
  }
  const ctor = (name, Type) => function (...args) {
    return call(name, (...values) => new Type(...values), args);
  };
  const method = (obj, key) => (...args) => call(key, obj[key].bind(obj), args);
  const wrapped = {
    Mesh: wasm.Mesh,
    Manifold: Object.assign(ctor('Manifold', wasm.Manifold), { cube: method(wasm.Manifold, 'cube') }),
    CrossSection: {
      circle: method(wasm.CrossSection, 'circle'),
      prototype: { constructor: ctor('CrossSection', wasm.CrossSection.prototype.constructor) },
    },
    Vector2_vec2: ctor('contours', wasm.Vector2_vec2),
    Vector_vec2: ctor('points', wasm.Vector_vec2),
    _Revolve: method(wasm, '_Revolve'),
    _Extrude: method(wasm, '_Extrude'),
  };
  function balanced(label) {
    assert.equal(stats.duplicate, 0, label);
    assert.equal(stats.stale, 0, label);
    assert.equal(live.size, 0, label);
    assert.equal(stats.allocated, stats.released, label);
  }
  return { wasm: wrapped, stats, names, balanced, get live() { return live.size; } };
}
