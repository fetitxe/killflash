import type { Bounds, Section, Solid, Vec3 } from '../kernel/ports.js'
import type { Work } from '../domain/resolution/types.js'
import type { Region } from '../analysis/ports.js'

// Only the bindings used by the adapter. The low-level contour constructors
// and copied vectors are not part of Manifold's high-level JS interface.
type XY = { x: number, y: number }
interface Vector<T> {
  size(): number
  get(i: number): T
  push_back(point: T): void
  delete(): void
}
export type Contours = Vector<Vector<XY>>
interface MeshData {
  numProp: number
  triVerts: Uint32Array
  vertProperties: Float32Array
}
export interface NativeSection extends Section, Region {
  delete(): void
  area(): number
  isEmpty(): boolean
  translate(offset: [number, number]): NativeSection
  intersect(other: NativeSection): NativeSection
  subtract(other: NativeSection): NativeSection
  _ToPolygons(): Contours
}
export interface NativeSolid extends Solid {
  delete(): void
  status(): string
  isEmpty(): boolean
  volume(): number
  boundingBox(): Bounds
  getMesh(): MeshData & { numVert: number }
  project(): NativeSection
  slice(z: number): NativeSection
  rotate(angles: Vec3): NativeSolid
  translate(offset: Vec3): NativeSolid
  transform(matrix: number[]): NativeSolid
  add(other: NativeSolid): NativeSolid
  subtract(other: NativeSolid): NativeSolid
  intersect(other: NativeSolid): NativeSolid
}
export interface Bindings {
  Vector_vec2: new () => Vector<XY>
  Vector2_vec2: new () => Contours
  CrossSection: { circle(radius: number, segments: number): NativeSection, prototype: { constructor: new (paths: Contours, fill: number) => NativeSection } }
  _Extrude(paths: Contours, height: number, divisions: number, twist: number, scale: XY): NativeSolid
  _Revolve(paths: Contours, segments: number, degrees: number): NativeSolid
  Mesh: new (mesh: MeshData) => MeshData
  Manifold: {
    new (mesh: MeshData): NativeSolid
    cube(size: Vec3): NativeSolid
  }
}

export type SlicePlan = { segments: number } & (
  | { mode?: Exclude<Work['mode'], 'slotted'> }
  | ({ mode: 'slotted' } & Pick<Work, 'mountLength' | 'slotLength' | 'slotWidth' | 'slotCount'>)
)
