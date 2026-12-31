// From the bytes of a file to its surfaces, rooms and levels in metres. The names of elements, attributes and types, the units
// and their meaning come from the schema (GreenBuildingXML_Ver7.03.xsd in github.com/GreenBuildingXML/gbXML_Schemas; those of
// 5.10 and 8.01 have the same units). The limits are our own choice.
import { parseStrictXml, XmlRefusal, type XmlNode } from '../xml.js'
import type { RefusalCode, XYZ } from './types.js'

export class Refusal extends Error {
  constructor(readonly code: RefusalCode, readonly facts: Record<string, string | number> = {}) { super(code) }
}
export const limits = {
  bytes: 40_000_000,
  depth: 60,
  elements: 1_500_000,
  surfaces: 6000,
  openings: 6000,
  spaces: 1000,
  points: 60_000,
  /** The farthest that a point may lie from the origin, in metres. National grids go to some 7,000 km. */
  far: 1e7
}

// ---- Bytes to text
function encodingOf(bytes: Uint8Array): string {
  const [a, b, c] = bytes
  if (a === 0xff && b === 0xfe) return 'utf-16le'
  if (a === 0xfe && b === 0xff) return 'utf-16be'
  if (a === 0xef && b === 0xbb && c === 0xbf) return 'utf-8'
  // Without a byte order mark: a file begins with "<".
  if (a === 0x3c && b === 0) return 'utf-16le'
  if (a === 0 && b === 0x3c) return 'utf-16be'
  const head = String.fromCharCode(...bytes.subarray(0, 200)), said = /^\s*<\?xml[^>]*?encoding\s*=\s*["']([^"']*)["']/.exec(head)?.[1]
  if (said === undefined || /^(utf-?8|us-ascii)$/i.test(said)) return 'utf-8'
  throw new Refusal('ENCODING', { found: said.slice(0, 40) })
}
export function textOfFile(source: string | Uint8Array | ArrayBuffer): string {
  const size = typeof source === 'string' ? source.length : source.byteLength
  if (size > limits.bytes) throw new Refusal('TOO_LARGE', { bytes: size, limit: limits.bytes })
  if (typeof source === 'string') return source.replace(/^\ufeff/, '')
  const bytes = source instanceof Uint8Array ? source : new Uint8Array(source), encoding = encodingOf(bytes)
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(bytes)
  } catch {
    throw new Refusal('ENCODING', { found: encoding })
  }
}
export function documentOf(text: string): XmlNode {
  let root: XmlNode
  try {
    root = parseStrictXml(text, limits)
  } catch (error) {
    if (!(error instanceof XmlRefusal)) throw error
    if (error.code === 'TOO_DEEP') throw new Refusal('TOO_DEEP', { limit: limits.depth })
    if (error.code === 'TOO_MANY_ELEMENTS') throw new Refusal('TOO_MANY', { what: 'elements', limit: limits.elements })
    throw new Refusal(error.code)
  }
  if (local(root) !== 'gbXML') throw new Refusal('NOT_GBXML', { found: local(root).slice(0, 40) })
  return root
}

// ---- Elements. A file may write its elements with a prefix.
const local = ({ name }: XmlNode) => name.slice(name.indexOf(':') + 1)
export const all = (node: XmlNode | undefined, name: string): XmlNode[] => node ? node.children.filter(item => local(item) === name) : []
export const one = (node: XmlNode | undefined, name: string): XmlNode | undefined => node?.children.find(item => local(item) === name)
/** Words of the file, short enough to show. */
export const words = (text: string | undefined) => (text ?? '').replace(/\s+/g, ' ').trim().slice(0, 80)
export const nameOf = (node: XmlNode | undefined) => words(one(node, 'Name')?.text)
/** A number as XML writes it. `Number` alone would take an empty text for 0, and "0x10" or "Infinity" for numbers. */
export function numeral(text: string | undefined): number {
  const said = (text ?? '').trim()
  return /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(said) ? Number(said) : NaN
}

// ---- Units
const inch = 0.0254
/** `lengthUnitEnum` of the schema. The names of areas and volumes are these with a word before them. */
const lengths: ReadonlyMap<string, number> = new Map([
  ['Kilometers', 1000], ['Meters', 1], ['Centimeters', 0.01], ['Millimeters', 0.001],
  ['Miles', inch * 63360], ['Yards', inch * 36], ['Feet', inch * 12], ['Inches', inch]
])
const powers = { length: { before: '', power: 1 }, area: { before: 'Square', power: 2 }, volume: { before: 'Cubic', power: 3 } } as const
export type Quantity = keyof typeof powers
function factor(quantity: Quantity, unit: string | undefined): number {
  const { before, power } = powers[quantity], found = unit?.startsWith(before) ? lengths.get(unit.slice(before.length)) : undefined
  if (found === undefined) throw new Refusal('UNIT', { quantity, found: words(unit) })
  return found ** power
}
export type Units = (quantity: Quantity, node?: XmlNode) => number
/** The size of a unit: that of the element, or else that of the document. One that is missing or not in the schema is refused. */
export function unitsOf({ attributes }: XmlNode): Units {
  const usual = { length: factor('length', attributes.lengthUnit), area: factor('area', attributes.areaUnit), volume: factor('volume', attributes.volumeUnit) }
  return (quantity, node) => node?.attributes.unit === undefined ? usual[quantity] : factor(quantity, node.attributes.unit)
}

// ---- Points
export class Points {
  private count = 0
  constructor(private readonly units: Units) {}
  length(node: XmlNode | undefined, fallback?: XmlNode): number {
    const value = numeral(node?.text) * this.units('length', node?.attributes.unit === undefined ? fallback : node)
    if (!(Math.abs(value) <= limits.far)) throw new Refusal('COORDINATE', { found: words(node?.text), element: node ? local(node) : '' })
    return value
  }
  /** The points of the `PlanarGeometry` of a surface, an opening or a room, without repeated ones. */
  planar(node: XmlNode): XYZ[] {
    const geometry = one(node, 'PlanarGeometry'), out: XYZ[] = []
    for (const point of all(one(geometry, 'PolyLoop'), 'CartesianPoint')) {
      if (++this.count > limits.points) throw new Refusal('TOO_MANY', { what: 'points', limit: limits.points })
      const values = all(point, 'Coordinate').map(value => this.length(value, geometry))
      if (values.length !== 3) return []
      const [x, y, z] = values as XYZ, last = out.at(-1)
      if (!last || apart(last, [x, y, z]) > 1e-4) out.push([x, y, z])
    }
    while (out.length > 1 && apart(out[0]!, out.at(-1)!) <= 1e-4) out.pop()
    return out
  }
}
const apart = (a: XYZ, b: XYZ) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
