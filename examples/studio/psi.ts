// The ψ values that a visitor gave to junctions of a described house, as text: `wallFloor:0.3,outsideCorner:0.05`. A
// junction that is not named keeps the usual detail, so a house without any has the empty text, as every older file.
import type { ShapedHouse } from '../../dist/index.js'

export type Junction = keyof ShapedHouse['envelope']['junctions']
/** The junctions that a described house can have, in the order of the list on the page. */
export const kinds = [
  'wallFloor',
  'intermediateFloor',
  'wallRoof',
  'outsideCorner',
  'insideCorner',
  'ridge',
  'lowerWallRoof',
  'roofStep',
  'atticWallTop',
  'atticWallFoot',
  'garageEdge',
  'garageCeilingEdge',
  'sunspaceEdge',
  'partyWallCorner',
  'partyWallRoof',
  'partyWallRecess',
  'partyWallStep'
] as const satisfies readonly Junction[]
export type Given = Partial<Record<(typeof kinds)[number], number>>
/** In W/(m·K). The highest is well above a bare concrete floor that runs through a wall. */
export const psiRange = [0, 1.5] as const

export const readPsi = (text: string): Given =>
  Object.fromEntries(text ? text.split(',').map(item => [item.split(':')[0], Number(item.split(':')[1])]) : [])
/** One way to write the same values, so that two equal houses are one. */
export const writePsi = (given: Given) =>
  kinds.flatMap(kind => (given[kind] === undefined ? [] : [kind + ':' + given[kind]])).join(',')
/** Whether text from a file or a link is what this page writes. */
export function isPsi(text: unknown) {
  if (typeof text !== 'string') return false
  const given = readPsi(text),
    [min, max] = psiRange
  return (
    writePsi(given) === text &&
    Object.values(given).every(value => value >= min && value <= max && Math.round(1000 * value) / 1000 === value)
  )
}
