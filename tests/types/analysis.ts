import type { OpticalInput, Pair } from '../../src/application/ports.js'
import type { ProjectionOps, Inspect, Region } from '../../src/analysis/ports.js'
import type { Solid } from '../../src/kernel/ports.js'
import { opticalAudit } from '../../src/analysis/optics.js'

declare const input: OpticalInput
declare const inspect: Inspect
declare const ops: ProjectionOps
declare const region: Region
declare const body: Solid
declare const pair: Pair

const report = opticalAudit(inspect, input)
const net: number = report.measure({ axial: 100 }).net
const losses = report.measure().losses
// @ts-expect-error Chart samples have no polygon or attribution data.
report.measure({}, false).losses
// @ts-expect-error No exportable part may be appended while analysing an assembly.
input.components.push(input.components[0])
// @ts-expect-error A pair always contains two printable components.
const third = pair.ids[2]
// @ts-expect-error A projection can intersect another region but never a raw solid.
ops.intersect(region, body)
// @ts-expect-error A projection does not expose a native destructor.
region.delete()
// @ts-expect-error A projection must supply the entire transform.
ops.project(0, [1, 0, 0])
// @ts-expect-error Optical samples cannot retain the native projection.
report.measure().delete()
