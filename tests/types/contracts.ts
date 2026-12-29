import type { Axial, Diameter, FieldState, Fields, Parameters, Radial } from '../../src/domain/contracts.js'
import type { Action, FileV5, Header, Reply, Request } from '../../src/application/ports.js'
import { PROTOCOL } from '../../src/application/protocol.js'
import { resolveDesign } from '../../src/domain/resolution/resolve.js'

declare const p: Parameters
declare const width: Radial
declare const clearance: Diameter
declare const offset: Axial
declare const file: FileV5
const plan = resolveDesign(p)
const effectiveDiameter: Diameter = plan.fitAt(offset)
const wallRadius: Radial = plan.outerAt(offset)
// @ts-expect-error Profile coordinates must be axial lengths.
plan.innerAt(clearance)
// @ts-expect-error A diameter is not a radius.
const mistakenRadius: Radial = plan.fitEnd
// @ts-expect-error Files have to be decoded before resolution.
resolveDesign(file)
const head = { protocol: PROTOCOL, kind: 'generate', revision: 3, id: 5 } as const satisfies Header
const request = { ...head, parameters: p } satisfies Request
const play: Fields['cartridgeAxialPlay'] = offset
const fit: Fields['clearance'] = clearance
const empty: FieldState<'lensRecess'> = { raw: '', status: 'valid', exact: null, origin: 'user' }
// @ts-expect-error Diametral clearance cannot be replaced with a radial wall.
const wrong: Fields['clearance'] = width
// @ts-expect-error Angular and axial values are separate quantities.
const rotation: Fields['rotation'] = offset
// @ts-expect-error An incomplete field has no usable value.
const draft: FieldState<'height'> = { raw: '-', status: 'invalid', exact: offset, origin: 'user' }
// @ts-expect-error A public file must go through the decoder.
const flat: Parameters = file
// @ts-expect-error The schema and protocol have independent versions.
const wrongVersion: Request = { ...request, protocol: file.schemaVersion }
// @ts-expect-error Checks cannot return a generated model as their only response.
const check: Reply = { ...head, kind: 'check', ok: true }
// @ts-expect-error A check result cannot authorize download.
const generated: Reply = { ...head, ok: true, checkOnly: true }
// @ts-expect-error A commercial clamp has no printable component.
const action: Action = 'clamp'

// An integral design has no cartridge travel, a smooth mount has no thread.
declare const fitReport: import('../../src/domain/resolution/types.js').AssemblyFit
const entryGap: number | undefined = fitReport.entry
// @ts-expect-error Travel is available only after checking the construction.
const axialTravel: number = fitReport.travel.high
// @ts-expect-error A thread is optional even in a resolved assembly.
const lead: number = fitReport.thread.lead
