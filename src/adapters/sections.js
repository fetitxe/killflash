/** @import { Bindings, Contours, NativeSection } from './bindings.js' */
/** @import { Path } from '../kernel/ports.js' */
import { convertNative, withResources } from '../kernel/resources.js';

// Manifold 3.5.5's JS helpers leave some temporary Embind vectors alive.
// Keep the low-level bindings here. push_back copies a contour and get()
// returns a separate owned copy. Neither is freed by deleting the parent.
const POSITIVE = 2;
/** @param {Bindings} wasm @param {Path[]} polygons */
export function positiveSection(wasm, polygons) {
  return convertNative(new wasm.Vector2_vec2(), contours => {
    for (const polygon of polygons) {
      const points = new wasm.Vector_vec2();
      try {
        for (const [x, y] of polygon) points.push_back({ x, y });
        contours.push_back(points);
      } finally { points.delete(); }
    }
    const Section = wasm.CrossSection.prototype.constructor;
    return new Section(contours, POSITIVE);
  });
}

/** @template T @param {NativeSection} section @param {(contours: Contours) => T} read */
function withContours(section, read) {
  return withResources(own => read(own(section._ToPolygons())));
}

/** @param {NativeSection} section */
export function polygonsOf(section) {
  return withContours(section, contours => {
    const polygons = [];
    for (let i = 0, n = contours.size(); i < n; i++) {
      const points = contours.get(i);
      try {
        /** @type {Path} */
        const polygon = [];
        for (let j = 0, count = points.size(); j < count; j++) {
          const { x, y } = points.get(j);
          polygon.push([x, y]);
        }
        polygons.push(polygon);
      } finally { points.delete(); }
    }
    return polygons;
  });
}

/** @param {Bindings} wasm @param {NativeSection} section @param {number} height */
export function extrudeSection(wasm, section, height) {
  return convertNative(section._ToPolygons(), contours => wasm._Extrude(contours, height, 0, 0, { x: 1, y: 1 }));
}

/** @param {Bindings} wasm @param {NativeSection} section @param {number} segments */
export function revolveSection(wasm, section, segments) {
  return convertNative(section._ToPolygons(), contours => wasm._Revolve(contours, segments, 360));
}
