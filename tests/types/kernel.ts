import type { BodyPlan, Grid, Kernel, Section, Solid, Surface } from '../../src/kernel/ports.js'
import { buildPieces } from '../../src/kernel/build.js'
import { withResources } from '../../src/kernel/resources.js'

declare const kernel: Kernel
declare const body: Solid
declare const sheet: Section
declare const plan: BodyPlan
declare const grid: Grid

const mesh: Surface = kernel.surface(kernel.extrude(sheet, 1))
const pieces = buildPieces(kernel, plan, grid)
// @ts-expect-error A section cannot be used as a solid.
kernel.subtract(body, sheet)
// @ts-expect-error An exported mesh has no native lifetime.
withResources(own => own(mesh))
// @ts-expect-error Recipes borrow solids. Only their owner can delete them.
body.delete()
// @ts-expect-error A commercial accessory cannot be exported.
kernel.piece(body, 'clamp', true)
// @ts-expect-error Component arrays carry no handles.
pieces.components[0]?.delete()
