import type {
  Axes, Axial, Body, Calculation, Degrees, Design, Diameter, Fit, Grid, Mark, Optic,
  Parameters, Percent, PieceId, Printing, Problem, Radial, Ribs, Rings, Thread, Assessment
} from '../domain/contracts.js'

type RingSettings = Omit<Rings, 'oRingCount' | 'oRingSecondID' | 'oRingSecondPosition'> &
  ({ oRingCount: 'one' } | { oRingCount: 'two', oRingSecondPosition: Axial | null, oRingSecondID?: Diameter | null })
type Retention = { body: 'slotted', clamp: true, interface: 'direct' | 'rings' }
  | { body: 'rigid', clamp: false, interface: 'direct' | 'rings' | 'sleeve' | 'threaded' }
export type FileV5 = Readonly<{
  schemaVersion: 5
  calculation: Calculation
  mount: { position: Axes['position'], surface: Axes['shape'] }
  support: { type: Axes['stop'] }
  construction: { type: 'integral', retainer: 'none' } | { type: 'cartridge', retainer: 'visor' | 'plug' }
  optic: Optic
  grid: Grid
  body: Body & Partial<Ribs>
  printing: Printing
  derived: Mark
} & (
  | { retention: Retention & { interface: 'threaded' }, thread: Thread, fit: Fit }
  | { retention: Retention & { interface: 'rings' }, thread?: never, fit: Fit & RingSettings }
  | { retention: Retention & { interface: 'direct' | 'sleeve' }, thread?: never, fit: Fit }
)>

export type Mesh = Readonly<{ id: PieceId, positions: Float32Array, indices: Uint32Array }>
export type Piece = Mesh & Readonly<{ volume: number, triangles: number }>
export type Polygon = readonly (readonly [number, number])[]
interface Dimensions {
  fitEntrance: Diameter
  fitEnd: Diameter
  opticalFree: Diameter
  taperDegrees: Degrees
  cartridgeDiameter?: Diameter
  gridStart?: Axial
  ringStart?: Axial
  supportZ?: Axial
  ribs?: { centers: readonly number[] } | undefined
  thread?: { male: boolean, start: number, end: number } | undefined
}
export interface Pair {
  ids: readonly [PieceId, PieceId]
  kind: 'plug' | 'liner' | 'cartridge' | 'separate'
  interference: boolean
  volume: number
}
interface Travel { low: Axial, high: Axial, radial: Radial }
export interface Assembly {
  readonly parameters: Parameters
  readonly components: readonly Piece[]
  readonly coupons: readonly Piece[]
  readonly stats: { cells: number, diameter: Diameter, totalLength: Axial, volume: number, triangles: number }
  readonly dimensions: Dimensions
  readonly grid: { holes: readonly Polygon[], radius: Radial, partial: number }
  readonly reference?: { z: Axial, innerRadius: Radial } | null | undefined
  readonly audit: { components: readonly Pair[], coupons: readonly Pair[], travel?: Travel }
}
export type OpticalInput = Pick<Assembly, 'parameters' | 'grid' | 'dimensions' | 'reference'> &
  { components: readonly Mesh[], travel?: Travel | undefined }
export interface Incidence {
  angle: Degrees
  azimuth: Degrees
  radial?: Percent
  axial?: Percent
  direction?: Degrees
}
export type Feature = 'ribs' | 'shoulder' | 'thread' | 'frame' | 'seat'
export type Loss = { key: PieceId | Feature | 'rim', area: number }
export interface Sample<A extends number = Degrees> { angle: A, angular: number, net: number }
export interface Projection<A extends number = Degrees> extends Sample<A> {
  azimuth: A
  offset: { x: number, y: number, z: number }
  aperture: number
  open: number
  web: number
  extra: number
  rim: { center: readonly [number, number], radius: number } | null | undefined
  rimArea: number | null
  losses: readonly Loss[]
  hidden: number
  gridHidden: number
  partial: number
  total: number
  visible: readonly Polygon[]
  cells: readonly Polygon[]
  centered?: number
}

export type Action = PieceId | 'config' | 'coupon' | 'all'
export type Download = { name: string } & (
  | { kind: 'config', type: 'application/json', data: string }
  | { kind: PieceId | 'coupon', type: 'model/stl', data: ArrayBuffer }
  | { kind: 'coupon' | 'assembly', type: 'application/zip', data: ArrayBuffer }
)
export interface DesignPorts {
  decode(raw: unknown): { config: Design } | { error: Problem }
  serialize(p: Parameters): FileV5
  assess(draft: Design): Assessment
  generate(input: Design): Assembly
  exportFile(model: Assembly | null, action: Action, language: 'es' | 'en'): Download | null
}

type Failure = { ok: false, error: Problem }
interface Messages {
  generate: {
    request: { parameters: Parameters, checkOnly?: false }
    reply: ({ ok: true, checkOnly?: never } & Assembly) | Failure
  }
  check: {
    request: { parameters: Parameters, checkOnly: true }
    reply: { ok: true, checkOnly: true } | Failure
  }
  optics: {
    request: { options: Incidence, model?: OpticalInput, chart: boolean, chartOnly: boolean, report: boolean }
    reply: { result: Projection, samples?: never } | { samples: readonly Sample[], result?: never } | { failed: true }
  }
}
export type Kind = keyof Messages
export interface Header<K extends Kind = Kind> {
  protocol: 1
  id: number
  revision: number
  kind: K
}
export type Request<K extends Kind = Kind> = { [P in K]: Header<P> & Messages[P]['request'] }[K]
export type Reply<K extends Kind = Kind> = { [P in K]: Header<P> & Messages[P]['reply'] }[K]
export type Release = { release: true, protocol: 1 }
