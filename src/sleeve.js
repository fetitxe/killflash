import { PALETTE } from './palette.js';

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
