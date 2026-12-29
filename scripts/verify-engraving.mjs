import assert from 'node:assert/strict';
import { validateConfig } from '../src/io/config.js';
import { rayX } from '../tests/ray.js';

export function verifyEngraving(config, model) {
  const d = validateConfig(config), p = model.parameters;
  const z = (d.markZ ?? (d.gridStart ?? 0) + p.height / 2) - p.markHeight / 4;
  const body = model.components.find(piece => piece.id === 'body');
  const bottom = rayX(body, z, 0, -Math.PI / 2).at(-1);
  const opposite = rayX(body, z, 0, Math.PI / 2).at(-1);
  const inside = p.construction === 'integral' ? d.openingRadius : d.pocketRadius;
  assert.ok(Math.abs(opposite - bottom - p.markDepth) < 3e-4, 'Measured engraving depth');
  assert.ok(bottom * d.cos - inside >= 0.6 * (opposite * d.cos - inside) - 3e-4, 'Remaining wall');
}
