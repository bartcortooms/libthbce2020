// Invented homes of Sweet Home 3D, written by hand after the DTD of the program.
import { Buffer } from 'node:buffer'
import { deflateRawSync } from 'node:zlib'

// ---- A home in centimetres, y down, as the program writes it
const attributes = values =>
  Object.entries(values)
    .map(([name, value]) => ` ${name}='${value}'`)
    .join('')
export const tag = (name, values, inside = '') => `<${name}${attributes(values)}>${inside}</${name}>`
export const wall = (xStart, yStart, xEnd, yEnd, more = {}) =>
  tag('wall', { id: 'w', xStart, yStart, xEnd, yEnd, height: 250, thickness: 20, ...more })
/** Walls from point to point, back to the first. */
export const ring = (points, more) =>
  points.map(([x, y], i) => wall(x, y, ...points[(i + 1) % points.length], more)).join('')
export const room = (name, points, more = {}) =>
  tag('room', { name, ...more }, points.map(([x, y]) => `<point x='${x}' y='${y}'/>`).join(''))
export const opening = (name, x, y, width, height, elevation, more = {}) =>
  tag('doorOrWindow', { name, x, y, width, depth: 20, height, elevation, ...more })
export const home = (inside, more = {}) =>
  `<?xml version='1.0'?>\n${tag('home', { version: 7400, name: 'a.sh3d', wallHeight: 250, ...more }, inside)}`
export const compass = degrees =>
  tag('compass', { x: 0, y: 0, diameter: 100, northDirection: (degrees * Math.PI) / 180 })
/** 10 by 8 m outside: centre lines of walls of 20 cm. */
export const box = [
  [10, 10],
  [990, 10],
  [990, 790],
  [10, 790]
]
// ---- A zip
export function zip(entries, { count } = {}) {
  const parts = [],
    directory = []
  let at = 0
  for (const [name, text, { packed = true, method = packed ? 8 : 0, stated } = {}] of entries) {
    const raw = Buffer.from(text),
      data = packed ? deflateRawSync(raw) : raw,
      title = Buffer.from(name),
      local = Buffer.alloc(30),
      central = Buffer.alloc(46)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(method, 8)
    local.writeUInt16LE(title.length, 26)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(method, 10)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(stated ?? raw.length, 24)
    central.writeUInt16LE(title.length, 28)
    central.writeUInt32LE(at, 42)
    parts.push(local, title, data)
    directory.push(central, title)
    at += 30 + title.length + data.length
  }
  const end = Buffer.alloc(22),
    size = directory.reduce((sum, part) => sum + part.length, 0)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(count ?? entries.length, 10)
  end.writeUInt32LE(size, 12)
  end.writeUInt32LE(at, 16)
  return new Uint8Array(Buffer.concat([...parts, ...directory, end]))
}
