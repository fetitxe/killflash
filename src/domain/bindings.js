/** @import { FieldId } from './contracts.js' */
/** @import { Draft } from './catalog-types.js' */
import { secondRing, secondRingID, withORings, withRibs, threaded, always } from './options.js';
import { THREAD_DEFAULTS, O_RING_DEFAULTS, RIB_DEFAULTS } from './defaults.js';

// Keep the v5 property order stable. These records also preserve inactive
// dimensions. Optional blocks are written only for the corresponding feature.
/** @satisfies {Record<string, FieldId[]>} */
export const FILE_GROUPS = {
  optic: ['diameter', 'diameterEnd', 'frontFace', 'visorRimOpening', 'visorRimOuter', 'lensRecess'],
  grid: ['hexSize', 'wall', 'height', 'rim', 'cartridgeRim', 'openingMode', 'opticalDiameter', 'gridStandOff'],
  body: ['mountLength', 'skirt', 'frameDepth', 'chamferMode', 'chamfer', 'stopPosition', 'stopThickness', 'stopOpening', 'shoulderSizing', 'flangeWidth', 'sleeveThickness', 'sleeveFrontGap', 'sleeveLip', 'lipWidth', 'lipThickness', 'slotCount', 'slotWidth', 'slotLength', 'slotSizing', 'bridge', 'clampPosition', 'clampWidth', 'clampRecess', 'clampSizing', 'cartSizing', 'cartDiameter', 'cartridgeOverlap', 'cartridgeBodyWall', 'cartridgeSeat', 'retainerThickness', 'retainerLength', 'retainerChamfer'],
  fit: ['clearance', 'innerFit', 'outerFit', 'interference', 'cartridgeClearance', 'cartridgeAxialPlay', 'retainerInterference'],
  printing: ['rotation', 'segments', 'perimeterPolicy', 'residualWidth', 'couponLength'],
};

export const THREAD_FIELDS = Object.freeze(Object.keys(THREAD_DEFAULTS));
export const RIB_FIELDS = Object.freeze(Object.keys(RIB_DEFAULTS));
export const RING_FIELDS = Object.freeze(Object.keys(O_RING_DEFAULTS));

/** @type {Map<string, readonly string[]>} */
const paths = new Map([
  ['position', ['mount.position']], ['shape', ['mount.surface']], ['stop', ['support.type']],
  ['construction', ['construction.type', 'construction.retainer']],
  ['retention', ['retention.body', 'retention.clamp', 'retention.interface']],
]);
/** @type {Map<string, import('./catalog-types.js').Rule>} */
const conditional = new Map();
/** @param {string} group @param {readonly string[]} keys @param {import('./catalog-types.js').Rule} [when] */
function bind(group, keys, when = always) {
  for (const key of keys) {
    if (paths.has(key)) throw Error('Duplicate JSON field ' + key);
    paths.set(key, [group + '.' + key]);
    conditional.set(key, when);
  }
}
for (const [group, keys] of Object.entries(FILE_GROUPS)) bind(group, Object.freeze(keys));
Object.freeze(FILE_GROUPS);
bind('thread', THREAD_FIELDS, threaded);
bind('body', RIB_FIELDS, withRibs);
bind('fit', RING_FIELDS, withORings);
conditional.set('oRingSecondPosition', secondRing);
conditional.set('oRingSecondID', secondRingID);

/** @param {string} key */
export const persistenceRule = key => conditional.get(key) ?? always;
/** @param {Draft} p */
export const ringFields = p => RING_FIELDS.filter(key => persistenceRule(key)(p));

/** @param {FieldId} key */
export function pathsFor(key) {
  const result = paths.get(key);
  if (!result) throw Error('Missing JSON field ' + key);
  return Object.freeze(result);
}
