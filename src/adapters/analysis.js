/** @import { Bindings, NativeSection, NativeSolid } from './bindings.js' */
/** @import { Intersections, Inspect, ProjectionOps, Inspection } from '../analysis/ports.js' */
import { nativeScope, withResources } from '../kernel/resources.js';
import { reconstruct } from './manifold.js';
import { ParameterError, required } from '../domain/resolution/validation.js';
import { positiveSection, polygonsOf } from './sections.js';

/** @param {Bindings} wasm @returns {Intersections} */
export function intersections(wasm) {
  return (parts, visit) => {
    if (parts.length < 2) return;
    withResources(own => {
      const solids = parts.map(part => {
        const solid = own(reconstruct(wasm, part));
        if (solid.status() !== 'NoError' || solid.isEmpty()) throw new ParameterError('error.auditMesh');
        return { id: part.id, solid };
      });
      for (const [i, a] of solids.entries()) for (const b of solids.slice(i + 1)) {
        withResources(temporary => {
          const overlap = temporary(a.solid.intersect(b.solid));
          if (overlap.status() !== 'NoError') throw new ParameterError('error.auditMesh');
          const volume = Math.abs(overlap.volume());
          if (!Number.isFinite(volume)) throw new ParameterError('error.auditMesh');
          visit([a.id, b.id], { volume, mesh: () => overlap.getMesh() });
        });
      }
    });
  };
}

/** @param {Bindings} wasm @returns {Inspect} */
export function inspection(wasm) {
  return parts => {
    const resources = nativeScope();
    /** @type {NativeSolid[]} */
    const solids = [];
    let closed = false;
    try {
      for (const part of parts) {
        const solid = resources.own(reconstruct(wasm, part));
        if (solid.status() !== 'NoError' || solid.isEmpty()) throw new Error('mesh');
        solids.push(solid);
      }
    } catch (error) {
      resources.dispose([error]);
      throw error;
    }
    /** @type {Inspection['project']} */
    const project = run => {
      if (closed) throw new Error('Closed optical inspection');
      return withResources(own => {
        /** @type {ProjectionOps<NativeSection>} */
        const ops = {
          cross: paths => own(positiveSection(wasm, paths)),
          disk: (xy, radius, count) => own(own(wasm.CrossSection.circle(radius, count)).translate(xy)),
          project: (i, matrix) => own(own(required(solids[i]).transform(matrix)).project()),
          intersect: (a, b) => own(a.intersect(b)),
          subtract: (a, b) => own(a.subtract(b)),
          area: a => a.area(),
          isEmpty: a => a.isEmpty(),
          polygons: polygonsOf,
        };
        return run(ops);
      });
    };
    return { project, dispose() {
      closed = true;
      solids.length = 0;
      resources.dispose();
    } };
  };
}
