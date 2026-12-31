// Whether a file is gbXML, and its shape, read by a worker so that a slow file does not hold the page.
import { createWorker } from '../studio-worker-factory.ts'
import { L } from './i18n.ts'
import { refuse } from './plan-house.ts'
import { shapeOf } from './plan-import-gbxml.ts'
import type { GbxmlBuilding } from '../../dist/gbxml/index.js'
import type { Answer } from './types.ts'

/** The first element of an XML text, without its prefix. Comments and instructions may stand before it. */
export const rootOf = (text: string) =>
  /^\uFEFF?(?:\s+|<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<![A-Za-z][^>]*>)*<(?:[\w.-]+:)?([A-Za-z_][\w.-]*)/.exec(text)?.[1]
/** Whether these bytes, the beginning of a file, are of a gbXML one. Revit writes UTF-16, which is no text to the browser. */
export function isGbxml(start: Uint8Array) {
  const [a, b] = start,
    encoding = (a === 0xff && b === 0xfe) || b === 0 ? 'utf-16le' : (a === 0xfe && b === 0xff) || a === 0 ? 'utf-16be' : 'utf-8' // prettier-ignore
  return rootOf(new TextDecoder(encoding).decode(start)) === 'gbXML'
}
/** The two whole houses that we tried take well under a second. */
const patienceMs = 15_000
/** The building in a gbXML file. Rejects with the reason in words, also when the reading takes too long. */
export function readShape(source: string | Uint8Array, patience = patienceMs): Promise<GbxmlBuilding> {
  const worker = createWorker()
  let late: ReturnType<typeof setTimeout> | undefined
  return new Promise<Extract<Answer, { type: 'shape' }>['reading']>((done, fail) => {
    late = setTimeout(() => fail(undefined), patience)
    worker.onerror = fail
    worker.onmessage = ({ data }: MessageEvent<Answer>) => (data.type === 'shape' ? done(data.reading) : fail(data))
    worker.postMessage({ type: 'shape', source })
  })
    .catch(fault =>
      refuse(
        fault
          ? L('Ce fichier gbXML ne se lit pas.', 'This gbXML file cannot be read.')
          : L(
              'Ce fichier est trop long à lire ici. Exportez le bâtiment seul, avec moins de détails, puis rouvrez-le.',
              'This file takes too long to read here. Export the building alone, with less detail, then open it again.'
            )
      )
    )
    .then(shapeOf)
    .finally(() => {
      clearTimeout(late)
      worker.terminate()
    })
}
