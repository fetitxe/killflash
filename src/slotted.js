import { clampBand } from './kernel/features.js';
export { clampBand };
export { SLOT_ARC_SEGMENTS, sizeSlots, validateSlots } from './domain/resolution/slots.js';

// The commercial clamp has no specified thickness. Show its contact zone
// on the nominal skirt, including both ramps, without inventing a diameter.
export function clampContact(p, { skirtOuterEntrance, skirtOuterEnd }) {
  const band = clampBand(p);
  const start = p.clampPosition - p.mountLength;
  const nodes = band.nodes.length ? band.nodes : [start, start + p.clampWidth];
  return nodes.map(z => {
    const u = (z + p.mountLength) / p.mountLength;
    return [(skirtOuterEntrance + u * (skirtOuterEnd - skirtOuterEntrance)) / 2 - band.depth(z), z];
  });
}
