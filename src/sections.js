// Manifold 3.5.5's JS helpers leave some temporary Embind vectors alive.
// Keep the low-level bindings here. push_back copies a contour and get()
// returns a separate owned copy. Neither is freed by deleting the parent.
const POSITIVE = 2;
export function positiveSection(wasm, polygons) {
  const contours = new wasm.Vector2_vec2();
  try {
    for (const polygon of polygons) {
      const points = new wasm.Vector_vec2();
      try {
        for (const [x, y] of polygon) points.push_back({ x, y });
        contours.push_back(points);
      } finally { points.delete(); }
    }
    const Section = wasm.CrossSection.prototype.constructor;
    return new Section(contours, POSITIVE);
  } finally { contours.delete(); }
}

function withContours(section, read) {
  const contours = section._ToPolygons();
  try { return read(contours); }
  finally { contours.delete(); }
}

export function polygonsOf(section) {
  return withContours(section, contours => {
    const polygons = [];
    for (let i = 0, n = contours.size(); i < n; i++) {
      const points = contours.get(i);
      try {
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

export function extrudeSection(wasm, section, height) {
  return withContours(section, contours => wasm._Extrude(contours, height, 0, 0, { x: 1, y: 1 }));
}

export function revolveSection(wasm, section, segments) {
  return withContours(section, contours => wasm._Revolve(contours, segments, 360));
}
