import type { Mesh, Pair } from '../application/ports.js'
import type { Plan } from '../domain/resolution/types.js'
export type { Feature, Loss } from '../application/ports.js'

export type FitPlan = Plan & { assemblyFit: NonNullable<Plan['assemblyFit']> }
export type Travel = { low: number, high: number, radial: number }
export type Motion = { radial?: number, direction?: number, axial?: number }
export type Ray = Motion & { angle?: number, azimuth?: number }
export type Point = [number, number]
export type Path = Point[]
export type Matrix = [number, number, number, number, number, number, number, number,
  number, number, number, number, number, number, number, number]
export type Overlap = { vertProperties: Float32Array, triVerts: Uint32Array, numProp: number }
export type Intersection = { volume: number, mesh(): Overlap }
export type VisitPair = (ids: Pair['ids'], overlap: Intersection) => void
export type Intersections = (parts: readonly Mesh[], visit: VisitPair) => void

// Shapes exist only for the duration of a projection. The adapter owns the
// solids of this inspection and reuses them between successive incidences.
declare const region: unique symbol
export type Region = { readonly [region]: 'projection' }
export interface ProjectionOps<R extends Region = Region> {
  cross(contours: Path[]): R
  disk(center: Point, radius: number, segments: number): R
  project(index: number, matrix: Matrix): R
  intersect(a: R, b: R): R
  subtract(a: R, b: R): R
  area(a: R): number
  isEmpty(a: R): boolean
  polygons(a: R): Path[]
}
export interface Inspection {
  project<T>(run: (ops: ProjectionOps) => T): T
  dispose(): void
}
export type Inspect = (pieces: readonly Mesh[]) => Inspection
