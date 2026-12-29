// Units at the domain boundary. Runtime validation still belongs to the solver.
declare const unit: unique symbol
type Quantity<U extends string> = number & { readonly [unit]: U }
export type Diameter = Quantity<'diametral-mm'>
export type Radial = Quantity<'radial-mm'>
export type Axial = Quantity<'axial-mm'>
export type Length = Quantity<'mm'>
export type Degrees = Quantity<'degrees'>
export type Percent = Quantity<'percent'>
export type Count = Quantity<'count'>
export type PieceId = 'body' | 'cartridge' | 'retainer' | 'sleeve'
export type Calculation = 'legacy' | 'resolved' | 'housing' | 'extendedRing'
export type Mode = 'insert' | 'outer' | 'slotted' | 'sleeve'
export type Sizing = 'auto' | 'custom'

export interface Axes {
  position: 'internal' | 'external'
  shape: 'cylinder' | 'cone'
  construction: 'integral' | 'visor' | 'retainer'
  retention: 'direct' | 'rings' | 'slotted' | 'sleeve' | 'threaded'
  stop: 'none' | 'flange' | 'shoulder'
}

export interface Optic {
  diameter: Diameter
  diameterEnd: Diameter
  frontFace: 'flush' | 'measured'
  visorRimOpening: Diameter | null
  visorRimOuter: Diameter | null
  lensRecess: Axial | null
}
export interface Grid {
  hexSize: Length
  wall: Length
  height: Axial
  rim: Radial
  cartridgeRim: Radial
  openingMode: Sizing
  opticalDiameter: Diameter
  gridStandOff: Axial
}
export interface Body {
  mountLength: Axial
  skirt: Radial
  frameDepth: Axial
  chamferMode: Sizing
  chamfer: Length
  stopPosition: Axial
  stopThickness: Axial
  stopOpening: Diameter
  shoulderSizing: Sizing
  flangeWidth: Radial
  sleeveThickness: Radial
  sleeveFrontGap: Axial
  sleeveLip: boolean
  lipWidth: Radial
  lipThickness: Axial
  slotCount: Count
  slotWidth: Length
  slotLength: Axial
  slotSizing: Sizing
  bridge: Axial
  clampPosition: Axial
  clampWidth: Axial
  clampRecess: Radial
  clampSizing: Sizing
  cartSizing: 'auto' | 'fixed'
  cartDiameter: Diameter
  cartridgeOverlap: Radial
  cartridgeBodyWall: Radial
  cartridgeSeat: Axial
  retainerThickness: Axial
  retainerLength: Axial
  retainerChamfer: Length
}
export interface Fit {
  clearance: Diameter
  innerFit: Diameter
  outerFit: Diameter
  interference: boolean
  cartridgeClearance: Diameter
  cartridgeAxialPlay: Axial
  retainerInterference: Diameter
}
export interface Rings {
  oRingCount: 'none' | 'one' | 'two'
  oRingID: Diameter | null
  oRingSecondID: Diameter | null
  oRingSection: Diameter
  oRingSqueeze: Percent
  oRingPosition: Axial | null
  oRingSecondPosition: Axial | null
}
export interface Ribs {
  ribCount: Count
  ribHeight: Radial
  ribWidth: Axial
}
export interface Thread {
  threadPitch: Axial
  threadDepth: Radial
  threadAngle: Degrees
  threadFlat: Axial
  threadStarts: Count
  threadHand: 'right' | 'left'
  threadRunout: Axial
  threadRelief: Axial
}
export interface Printing {
  rotation: Degrees
  segments: 96 | 192 | 384
  perimeterPolicy: 'clip' | 'close'
  residualWidth: Length
  couponLength: Axial
}

export type Fields = Axes & Optic & Grid & Body & Fit & Rings & Ribs & Thread & Printing
export type FieldId = keyof Fields
export type FieldState<K extends FieldId> = Readonly<{
  raw: string
  origin: 'user' | 'automatic' | 'import' | 'default'
} & ({ status: 'valid', exact: Fields[K] } | { status: 'empty' | 'invalid', exact?: never })>

type WithThread = { retention: 'threaded' } & Thread
type WithoutThread = { retention: Exclude<Axes['retention'], 'threaded'> }
export type Design = Readonly<Omit<Fields, keyof Thread | 'retention'> & (WithThread | WithoutThread) & {
  schemaVersion: 5
  calculation: Calculation
  mode: Mode
}>
export type Mark = Readonly<{ mark: true, markHeight: Axial, markDepth: Radial }>
export type Parameters = Design & Mark

export interface Problem {
  readonly code: `error.${string}`
  readonly fields: readonly string[]
  readonly params: Readonly<Record<string, unknown>>
}
export interface Limit {
  readonly field: FieldId | 'lensDistance'
  readonly actual: number | null
  readonly op: '<' | '≤' | '>' | '≥'
  readonly bound: number
  readonly failed: boolean
  readonly quantity?: string | undefined
}
export interface Resolution {
  readonly p: Parameters
  readonly fitEntrance: Diameter
  readonly fitEnd: Diameter
  readonly opticalFree: Diameter
  readonly openingRadius: Radial
  readonly fitAt: (z: Axial) => Diameter
  readonly innerAt: (z: Axial) => Radial
  readonly outerAt: (z: Axial) => Radial
}
export type Assessment = { readonly limits: readonly Limit[] } &
  ({ result: Resolution, error?: never } | { error: Problem, result?: never })
