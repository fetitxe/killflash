import { PALETTE } from './palette.js';

// In both constructions, the rear mouth is at -L and the front datum at Z=0.
// The lip extends behind the mouth. The inner profile already includes the ribs.
export function buildSleeve(d, revolve) {
  const { p, cos } = d;
  if (p.mode !== 'sleeve') return null;
  const inner = z => {
    const u = (z + p.mountLength) / p.mountLength;
    return (d.sleeveInnerEntrance + (d.sleeveInnerEnd - d.sleeveInnerEntrance) * u) / (2 * cos);
  };
  const outer = z => inner(z) + p.sleeveThickness / cos;
  const a = -p.mountLength, b = -p.sleeveFrontGap;
  const start = p.sleeveLip ? a - p.lipThickness : a;
  const outside = [...(p.sleeveLip ? [[outer(a) + p.lipWidth, start], [outer(a) + p.lipWidth, a]] : []), [outer(a), a], [outer(b), b]];
  const nodes = [...new Set([start, a, Math.min(b, start + p.chamfer), b])].sort((x, y) => x - y);
  const inside = nodes.map(z => [inner(Math.max(a, z)) + Math.max(0, p.chamfer - (z - start)), z]);
  if (d.ribs) inside.splice(inside.length - 1, 0, ...d.ribs.profile);
  return revolve([...outside, ...inside.reverse()]);
}

export function sleeveDimensions(d) {
  const { p } = d;
  if (p.mode !== 'sleeve') return {};
  return {
    sleeveInnerEntrance: d.sleeveInnerEntrance, ribs: d.ribs?.dimensions,
    sleeveInnerEnd: d.sleeveInnerEntrance + (d.sleeveInnerEnd - d.sleeveInnerEntrance) * (1 - p.sleeveFrontGap / p.mountLength),
    sleeveOuterEntrance: d.sleeveOuterEntrance,
    sleeveOuterEnd: d.sleeveOuterEntrance + (d.sleeveOuterEnd - d.sleeveOuterEntrance) * (1 - p.sleeveFrontGap / p.mountLength),
  };
}

export function sleeveNote(d) {
  const { p } = d;
  const overlap = p.innerFit < 0 || p.outerFit < 0 || d.ribs?.dimensions.fit < 0;
  return { key: p.interference && overlap ? 'note.interference' : 'note.sleeve' };
}

// Tint olive with mineral to distinguish the liner from the cartridge.
export const linerColor = '#' + [1, 3, 5].map(i => {
  const channel = color => parseInt(color.slice(i, i + 2), 16);
  return Math.round((channel(PALETTE.olive) + channel(PALETTE.mineral)) / 2).toString(16).padStart(2, '0');
}).join('');
