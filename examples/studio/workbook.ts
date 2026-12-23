// The two weather years of a zone out of the ministry's Excel workbook, as the CSV text the rest of the page reads.
// An .xlsx file is a zip of XML parts. Only the parts that are needed are unpacked, and nothing else is opened.
import { L } from './i18n.ts'
import type { Mode } from './weather-file.ts'
import type { Zone } from './types.ts'

export const isWorkbook = (name: string) => /\.xlsx$/i.test(name)

const unreadable = () => new Error(L('Ce classeur ne se lit pas.', 'This workbook cannot be read.'))
/** One sheet of a year holds a few megabytes. A part far above that is not one. */
const most = 80e6

interface Part {
  method: number
  packed: number
  size: number
  at: number
}
/** The parts of a zip, from the directory at its end. */
function partsOf(view: DataView) {
  let end = view.byteLength - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw unreadable()
  const parts = new Map<string, Part>(),
    text = new TextDecoder()
  let at = view.getUint32(end + 16, true)
  for (let left = view.getUint16(end + 10, true); left > 0; left--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw unreadable()
    const name = view.getUint16(at + 28, true)
    parts.set(text.decode(new Uint8Array(view.buffer, view.byteOffset + at + 46, name)), {
      method: view.getUint16(at + 10, true),
      packed: view.getUint32(at + 20, true),
      size: view.getUint32(at + 24, true),
      at: view.getUint32(at + 42, true)
    })
    at += 46 + name + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
  }
  return parts
}
async function unpack(view: DataView, { method, packed, size, at }: Part) {
  if (size > most || ![0, 8].includes(method)) throw unreadable()
  const from = view.byteOffset + at + 30 + view.getUint16(at + 26, true) + view.getUint16(at + 28, true),
    stream = new Blob([new Uint8Array(view.buffer as ArrayBuffer, from, packed)]).stream()
  return new Response(method ? stream.pipeThrough(new DecompressionStream('deflate-raw')) : stream).text()
}

const plain = (xml: string) =>
  xml
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, '&')
const attribute = (tag: string, name: string) => plain(new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? '')
/** The words of a shared or inline string, which may be cut into runs. */
const wordsOf = (xml: string) =>
  [...xml.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([^<]*)<\/(?:\w+:)?t>/g)].map(([, words]) => plain(words)).join('')
const columnOf = (cell: string) =>
  [.../^[A-Z]+/.exec(cell)![0]].reduce((column, letter) => 26 * column + letter.charCodeAt(0) - 64, 0) - 1

/** A sheet as CSV, with every value as it is stored and not as Excel shows it. */
function csvOf(sheet: string, shared: string[]) {
  const lines: string[] = []
  for (const [, row] of sheet.matchAll(/<(?:\w+:)?row(?:\s[^>]*[^/])?>(.*?)<\/(?:\w+:)?row>/gs)) {
    const cells: string[] = []
    for (const [, tag, inside] of row.matchAll(/<(?:\w+:)?c(\s[^>]*[^/])>(.*?)<\/(?:\w+:)?c>/gs)) {
      const type = attribute(tag, 't'),
        value = /<(?:\w+:)?v(?:\s[^>]*)?>([^<]*)</.exec(inside)?.[1] ?? ''
      cells[columnOf(attribute(tag, 'r'))] =
        type === 's' ? (shared[Number(value)] ?? '') : type === 'inlineStr' ? wordsOf(inside) : plain(value)
    }
    if (cells.some(Boolean)) lines.push(Array.from(cells, cell => cell ?? '').join(','))
  }
  return lines.join('\n') + '\n'
}

const sheetName = (zone: Zone, mode: Mode) => zone + '_Th-' + (mode === 'bc' ? 'BC' : 'D')
const alike = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '')

/** The years of a zone, each as a file of its own. The names of the sheets say the zone: another one is never taken. */
export async function yearsOf(file: File, zone: Zone, modes: readonly Mode[]): Promise<Record<string, File>> {
  const view = new DataView(await file.arrayBuffer()),
    parts = partsOf(view),
    read = (name: string) => {
      const part = parts.get(name)
      if (!part) throw unreadable()
      return unpack(view, part)
    },
    links = await read('xl/_rels/workbook.xml.rels'),
    targets = new Map(
      [...links.matchAll(/<Relationship\s[^>]*>/g)].map(([tag]) => [attribute(tag, 'Id'), attribute(tag, 'Target')])
    ),
    sheets = new Map(
      [...(await read('xl/workbook.xml')).matchAll(/<(?:\w+:)?sheet\s[^>]*>/g)].map(([tag]) => [
        alike(attribute(tag, 'name')),
        targets.get(attribute(tag, 'r:id')) ?? ''
      ])
    ),
    absent = modes.map(mode => sheetName(zone, mode)).filter(name => !sheets.has(alike(name)))
  if (absent.length)
    throw new Error(
      L(`Ce classeur n’a pas de feuille ${absent.join(' ni ')}.`, `This workbook has no sheet ${absent.join(' or ')}.`)
    )
  const shared = parts.has('xl/sharedStrings.xml')
    ? [...(await read('xl/sharedStrings.xml')).matchAll(/<(?:\w+:)?si>(.*?)<\/(?:\w+:)?si>/gs)].map(([, si]) =>
        wordsOf(si)
      )
    : []
  const years: Record<string, File> = {}
  for (const mode of modes) {
    const name = sheetName(zone, mode),
      target = sheets.get(alike(name))!,
      csv = csvOf(await read(target.startsWith('/') ? target.slice(1) : 'xl/' + target), shared)
    years[mode] = new File([csv], name + ' · ' + file.name, { type: 'text/csv' })
  }
  return years
}
