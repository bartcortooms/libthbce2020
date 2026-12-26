// A house as small as a word: its own walls, roof and windows in thin lines, so that one is told from the other.
import { flatsOf } from './home-words.ts'
import { s } from './dom.ts'
import { drawn } from './live.ts'
import { linesOf } from './house-lines.ts'
import { declare, massing } from './model.ts'
import { describedBy } from './own.ts'
import { describedMassing } from './own-massing.ts'
import { isDescribed } from './house-kind.ts'
import type { Inputs } from './types.ts'

const [WIDTH, HEIGHT] = [52, 34]
const sheet = (kind: string, viewBox: string, ...nodes: SVGElement[]) =>
  s('svg.portrait' + kind, { viewBox, 'aria-hidden': 'true' }, ...nodes)
/** From the front left, where the example has its bay. */
const AZIMUTH = -34
let count = 0

/** The room that the lines take: their corners are all there is to a drawing without a page to measure it. */
function roomOf(nodes: SVGElement[]) {
  const xs: number[] = [],
    ys: number[] = []
  const take = (node: Element, x: number, y: number) => {
    const [dx = 0, dy = 0] = (node.getAttribute('transform')?.match(/-?[\d.]+/g) ?? []).map(Number)
    const numbers = (node.getAttribute('d')?.match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number)
    numbers.forEach((value, i) => (i % 2 ? ys.push(value + y + dy) : xs.push(value + x + dx)))
    for (const child of node.children) take(child, x + dx, y + dy)
  }
  for (const node of nodes) take(node, 0, 0)
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)],
    k = Math.max((x1 - x0) / (WIDTH - 2), (y1 - y0) / (HEIGHT - 2)),
    [width, height] = [WIDTH * k, HEIGHT * k]
  return [(x0 + x1 - width) / 2, y1 + k - height, width, height].map(value => value.toFixed(3)).join(' ')
}
const shapeOf = (inputs: Inputs) =>
  isDescribed(inputs) ? describedMassing(describedBy(inputs)) : massing(declare(inputs))
function draw(inputs: Inputs) {
  const shape = shapeOf(inputs)
  // The file of a study does not say what the house looks like.
  if (!shape)
    return flatsOf(declare(inputs)) === undefined
      ? sheet('.plain', '0 0 52 34', s('path.face', { d: 'M12 33V15L26 4L40 15V33Z' }))
      : sheet('.plain', '0 0 52 34', s('path.face', { d: 'M14 33V4H38V33ZM14 13.7H38M14 23.3H38' }))
  const nodes = linesOf(shape, AZIMUTH, 'p' + ++count, [WIDTH, HEIGHT]).nodes.filter(
    ({ localName, classList, dataset }) =>
      localName !== 'defs' &&
      dataset.id !== 'floor' &&
      !['cast', 'contact', 'compass'].some(kind => classList.contains(kind))
  )
  return sheet('', roomOf(nodes), ...nodes)
}
export const portrait = (inputs: Inputs) => drawn('portrait' + inputs.json + JSON.stringify(inputs), () => draw(inputs))
/** Where a house can come: its plot. */
export const plot = () =>
  drawn('plot', () =>
    sheet(
      '.empty',
      '0 0 52 34',
      s('path', { d: 'M3 21L24 10L49 18L28 31Z' }),
      s('path.plus', { d: 'M26 16v9M21.5 20.5h9' })
    )
  )
