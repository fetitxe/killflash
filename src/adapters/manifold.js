/** @import { NativeSection, NativeSolid, Bindings, SlicePlan } from './bindings.js' */
/** @import { PieceId } from '../domain/contracts.js' */
/** @import { Kernel, Path, Triangles } from '../kernel/ports.js' */
import { withResources } from '../kernel/resources.js';
import { polygonArea } from '../kernel/polygon.js';
import { ModelError } from '../domain/resolution/validation.js';
import { validateMesh } from '../kernel/mesh-validation.js';
import { positiveSection, polygonsOf, extrudeSection, revolveSection } from './sections.js';

// Mesh is a JS descriptor. Manifold is an owned Embind handle.
/** @param {Bindings} wasm @param {Triangles} mesh */
export function reconstruct(wasm, { positions, indices }) {
  return new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: positions, triVerts: indices }));
}

// Copy even contiguous attributes. Neither subsequent WASM allocations nor
// transferring a different piece may detach an already validated mesh.
/** @param {NativeSolid} solid @param {string} [label] */
function surface(solid, label) {
  if (solid.status() !== 'NoError' || solid.isEmpty()) {
    if (!label) throw new ModelError('error.meshKernel');
    throw new ModelError('error.pieceInvalid', { piece: label });
  }
  const raw = solid.getMesh();
  const positions = new Float32Array(raw.numVert * 3);
  if (raw.numProp === 3) positions.set(raw.vertProperties);
  else for (let i = 0; i < raw.numVert; i++) {
    for (let k = 0; k < 3; k++) positions[3 * i + k] = /** @type {number} */ (raw.vertProperties[i * raw.numProp + k]);
  }
  const indices = new Uint32Array(raw.triVerts);
  const volume = validateMesh(positions, indices);
  if (label && Math.abs(volume - solid.volume()) > Math.max(0.01, volume * 1e-4))
    throw new ModelError('error.piecePrecision', { piece: label });
  return { positions, indices, volume, triangles: indices.length / 3 };
}

/** @param {PieceId} id @param {boolean} coupon */
export const pieceLabel = (id, coupon) => coupon
  ? 'piece.coupon' + id.charAt(0).toUpperCase() + id.slice(1) : 'piece.' + id;

/** @param {SlicePlan} p @param {NativeSolid} solid @param {PieceId} id @param {boolean} coupon */
function piece(p, solid, id, coupon) {
  const mesh = surface(solid, pieceLabel(id, coupon));
  return withResources(own => {
    const plan = polygonsOf(own(solid.project()));
    const rotated = own(solid.rotate([90, 0, 0]));
    const longitudinal = polygonsOf(own(rotated.slice(0)));
    let slotCut, sectorCut;
    if (!coupon && p.mode === 'slotted' && id !== 'sleeve') {
      if (id === 'body') {
        const z = -p.mountLength + (p.slotLength - p.slotWidth / 2) / 2;
        slotCut = polygonsOf(own(solid.slice(z)));
      }
      const sector = own(solid.rotate([0, 0, -180 / p.slotCount]));
      sectorCut = polygonsOf(own(own(sector.rotate([90, 0, 0])).slice(0)));
    }
    return { id, ...mesh, bounds: solid.boundingBox(), plan, longitudinal, slotCut, sectorCut };
  });
}

/** @template T @param {Bindings} wasm @param {SlicePlan} p
 * @param {(kernel: Kernel) => T} execute
 */
export function withKernel(wasm, p, execute) {
  return withResources(own => {
    /** @param {Path[]} polygons */
    const cross = polygons => own(positiveSection(wasm, polygons));
    /** @type {Kernel<NativeSolid, NativeSection>} */
    const operations = {
      cross,
      difference: (a, b) => own(a.subtract(b)),
      subtract: (a, b) => own(a.subtract(b)),
      extrude: (section, height) => own(extrudeSection(wasm, section, height)),
      revolve(profile) {
        const points = polygonArea(profile) < 0 ? [...profile].reverse() : profile;
        return own(revolveSection(wasm, cross([points]), p.segments));
      },
      cube: size => own(wasm.Manifold.cube(size)),
      fromTriangles(mesh) {
        const solid = own(reconstruct(wasm, mesh));
        if (solid.status() !== 'NoError') throw new ModelError('error.threadSurface');
        return solid;
      },
      rotate: (a, angles) => own(a.rotate(angles)),
      translate: (a, offset) => own(a.translate(offset)),
      transform: (a, matrix) => own(a.transform(matrix)),
      add: (a, b) => own(a.add(b)),
      intersect: (a, b) => own(a.intersect(b)),
      volume: a => a.volume(),
      isEmpty: a => a.isEmpty(),
      bounds: a => a.boundingBox(),
      surface: a => surface(a),
      piece: (a, id, coupon) => piece(p, a, id, coupon),
    };
    return execute(operations);
  });
}
