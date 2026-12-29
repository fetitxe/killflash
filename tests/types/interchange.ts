import type { Assembly, Download, FileV5 } from '../../src/application/ports.js'
import { prepareDownload } from '../../src/io/exports.js'
import { writeV5 } from '../../src/io/v5.js'
import { toEditorConfig } from '../../src/io/config.js'
import { downloadEvent } from '../../src/application/public.js'
import { encodeSTL } from '../../src/io/stl.js'
import { encodeZIP } from '../../src/io/zip.js'

declare const input: unknown
declare const model: Assembly
declare const packaging: Parameters<typeof prepareDownload>[3]
declare const file: Download
const draft = toEditorConfig(input).config
const wire: FileV5 = writeV5(model.parameters)
const result: Download | null = prepareDownload(model, 'coupon', 'en', packaging)
downloadEvent(draft.mode, file)
// @ts-expect-error Raw input must pass through the public reader.
writeV5(input)
// @ts-expect-error A grouped JSON record does not own exportable geometry.
prepareDownload(wire, 'body', 'en', packaging)
// @ts-expect-error The reference optic is not an export action.
prepareDownload(model, 'optic', 'es', packaging)
// @ts-expect-error Vertex indices are unsigned integers.
encodeSTL(new Float32Array(9), new Float32Array(3))
// @ts-expect-error ZIP payloads must be bytes or text.
encodeZIP([{ name: 'config.json', data: wire }], () => new Uint8Array())
// @ts-expect-error A sample ZIP and a rigid-body STL have different MIME types.
const incorrect: Download = { kind: 'body', name: 'body.zip', type: 'application/zip', data: new ArrayBuffer(0) }
