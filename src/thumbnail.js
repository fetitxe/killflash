export function thumbnail(model) {
  try {
    const canvas = document.createElement('canvas');
    const width = canvas.width = 256, height = canvas.height = 192;
    const context = canvas.getContext('2d');
    if (!context) return null;
    const image = context.createImageData(width, height);
    renderThumbnail(model.components, width, height, image.data);
    context.putImageData(image, 0, 0);
    return canvas.toDataURL('image/png');
  } catch { return null; } // A disabled canvas must not prevent saving.
}

// Orthographic projection of the validated components, independent of the
// viewer, its camera, hidden parts and WebGL availability. Positive Z faces
// the viewer. Keep only the nearest sample at each pixel.
export function renderThumbnail(components, width, height, rgba) {
  const depth = new Float32Array(width * height).fill(-Infinity);
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  const parts = components.map(({ positions: p, indices, color }) => {
    const vertices = new Float32Array(p.length);
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2], near = .6 * x - .8 * y;
      const u = .8 * x + .6 * y, v = .8 * near - .6 * z;
      vertices[i] = u;
      vertices[i + 1] = v;
      vertices[i + 2] = .6 * near + .8 * z;
      left = Math.min(left, u); right = Math.max(right, u);
      top = Math.min(top, v); bottom = Math.max(bottom, v);
    }
    return { vertices, indices, rgb: parseInt(color.slice(1), 16) };
  });
  const scale = .9 * Math.min(width / (right - left), height / (bottom - top));
  for (const { vertices: v, indices, rgb } of parts) {
    for (let i = 0; i < v.length; i += 3) {
      v[i] = (v[i] - (left + right) / 2) * scale + width / 2;
      v[i + 1] = (v[i + 1] - (top + bottom) / 2) * scale + height / 2;
      v[i + 2] *= scale;
    }
    for (let i = 0; i < indices.length; i += 3) {
      const a = 3 * indices[i], b = 3 * indices[i + 1], c = 3 * indices[i + 2];
      const x0 = v[a], y0 = v[a + 1], z0 = v[a + 2];
      const bx = v[b] - x0, by = v[b + 1] - y0, bz = v[b + 2] - z0;
      const cx = v[c] - x0, cy = v[c + 1] - y0, cz = v[c + 2] - z0;
      const nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx;
      if (nz >= 0) continue;
      const light = .44 + .61 * Math.max(0, (.48 * nx + .52 * ny - .7 * nz) / Math.hypot(nx, ny, nz));
      const x1 = Math.floor(Math.max(x0, v[b], v[c])), y1 = Math.floor(Math.max(y0, v[b + 1], v[c + 1]));
      const start = Math.ceil(Math.min(x0, v[b], v[c]));
      for (let y = Math.ceil(Math.min(y0, v[b + 1], v[c + 1])); y <= y1; y++) {
        for (let x = start; x <= x1; x++) {
          const s = ((x - x0) * cy - (y - y0) * cx) / nz;
          const t = (bx * (y - y0) - by * (x - x0)) / nz;
          if (s < 0 || t < 0 || s + t > 1) continue;
          const pixel = y * width + x, z = z0 + bz * s + cz * t;
          if (z <= depth[pixel]) continue;
          depth[pixel] = z;
          rgba[4 * pixel] = (rgb >> 16) * light;
          rgba[4 * pixel + 1] = ((rgb >> 8) & 255) * light;
          rgba[4 * pixel + 2] = (rgb & 255) * light;
          rgba[4 * pixel + 3] = 255;
        }
      }
    }
  }
}
