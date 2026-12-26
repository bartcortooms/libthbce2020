// A plain symbol of a house or of a block of flats, cut open and flat, for a study: its file does not give their shape.
// It is the same for every house and for every block, so nothing in it can be read as a size, a side, a number of storeys
// or of windows.
import { s } from './dom.ts'
import type { Path } from './budget.ts'

export interface Room {
  x: number
  y: number
  width: number
  height: number
}
/** What the symbol draws. The other paths pass through its room. */
export type SymbolPart = Extract<Path, 'roof' | 'air' | 'windows' | 'walls' | 'bridges' | 'floor'>
const drawn: SymbolPart[] = ['walls', 'roof', 'floor', 'windows', 'bridges', 'air']

/** The heights of the parts from top to bottom, as a share of the symbol. */
const EAVES = 0.35,
  SLAB = 0.93,
  VENT = [0.39, 0.45],
  WINDOW = [0.5, 0.64]
/** Where each path crosses the outline, from top to bottom on both sides. */
const heights: Record<Path, number> = {
  roof: 0.24,
  air: 0.42,
  sun: 0.56,
  windows: 0.57,
  opaque: 0.7,
  walls: 0.71,
  internal: 0.76,
  cooling: 0.79,
  storage: 0.82,
  heating: 0.84,
  bridges: 0.91,
  floor: 0.965
}

/** The middle of the bands against the symbol: each at the height of its part, and none over another. */
export function meetingPoints(list: { id: Path; size: number }[], { y, height }: Room) {
  const at = list.map(({ id }) => y + heights[id] * height),
    apart = (i: number) => (list[i - 1].size + list[i].size) / 2
  for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i], at[i - 1] + apart(i))
  // The lowest one stays above the slab, unless it is that of the floor, and pushes the others back up.
  const last = at.length - 1
  if (last >= 0) {
    const lowest = list[last].id === 'floor' ? y + height + 4 : y + SLAB * height
    at[last] = Math.min(at[last], lowest - list[last].size / 2)
  }
  for (let i = last; i > 0; i--) at[i - 1] = Math.min(at[i - 1], at[i] - apart(i))
  return at
}

/** The thickness of its walls. */
const thick = ({ height }: Room) => Math.max(7, height * 0.05)
/** How far from its middle a path meets the symbol: at its own part, or in the room. */
export function meets(id: Path, at: number, room: Room) {
  const { y, width, height } = room,
    wall = width * 0.43 - thick(room) / 2
  if (id === 'roof') return Math.min(width / 2, Math.max(0, ((at - y) / (EAVES * height)) * (width / 2)))
  if (id === 'floor') return width / 2 - 1
  return id === 'windows' || id === 'walls' || id === 'opaque' || id === 'bridges' || id === 'sun' ? wall : 0
}

const line = (...points: [number, number][]) => 'M' + points.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')
const box = (x: number, y: number, w: number, h: number) => line([x, y], [x + w, y], [x + w, y + h], [x, y + h]) + 'Z'

/** The storeys of a block, each as a share of its height: from its ceiling, its air inlet and its window. */
const storeys = [0.06, 0.35, 0.64].map(top => ({ top, vent: [top + 0.03, top + 0.07], window: [top + 0.1, top + 0.2] }))
/** The outline of each part of a block: a flat roof over three equal storeys. */
function outlinesOfBlock(room: Room): Record<SymbolPart, string> {
  const { y, width, height } = room,
    t = thick(room),
    middle = room.x + width / 2,
    half = width * 0.4,
    at = (share: number) => y + share * height,
    both = (draw: (left: number) => string) => draw(middle - half) + draw(middle + half - t),
    strip = (from: number, to: number, w = t) => both(left => box(left + (t - w) / 2, at(from), w, at(to) - at(from))),
    each = (draw: (storey: (typeof storeys)[number]) => string) => storeys.map(draw).join('')
  return {
    roof: box(middle - half - t * 0.4, y, 2 * half + t * 0.8, at(storeys[0].top) - y),
    walls: each(
      ({ top, vent, window }) =>
        strip(top, vent[0]) + strip(vent[1], window[0]) + strip(window[1], Math.min(SLAB, top + 0.29))
    ),
    windows: each(({ window: [from, to] }) => strip(from, to, t * 0.5)),
    floor: box(middle - half - t * 0.4, at(SLAB), 2 * half + t * 0.8, y + height - at(SLAB)),
    bridges: both(left => box(left, at(SLAB) - t * 0.8, t, t * 0.8)),
    air: each(
      ({ vent: [from, to] }) =>
        strip(from, to) + both(left => line([left, at((from + to) / 2)], [left + t, at((from + to) / 2)]))
    )
  }
}
/** The floors between the storeys lose nothing to the outside: they are lines. */
const floorsOfBlock = ({ x, y, width, height }: Room) =>
  storeys
    .slice(1)
    .map(({ top }) => line([x + width * 0.1, y + top * height], [x + width * 0.9, y + top * height]))
    .join('')

/** The outline of each part. */
function outlines(room: Room): Record<SymbolPart, string> {
  const { x, y, width, height } = room,
    t = thick(room),
    middle = x + width / 2,
    at = (share: number) => y + share * height,
    foot = at(SLAB),
    /** The two walls of the cut, from the outside of the house. */
    both = (draw: (left: number) => string) => draw(middle - width * 0.43) + draw(middle + width * 0.43 - t),
    strip = (from: number, to: number, w = t) => both(left => box(left + (t - w) / 2, at(from), w, at(to) - at(from))),
    // The roof is as thick as a wall, measured down.
    down = t * 1.35
  return {
    roof:
      line([x, at(EAVES)], [middle, y], [x + width, at(EAVES)]) +
      `L${line([x + width - down, at(EAVES)], [middle, y + down], [x + down, at(EAVES)]).slice(1)}Z`,
    walls: strip(EAVES, VENT[0]) + strip(VENT[1], WINDOW[0]) + strip(WINDOW[1], SLAB),
    windows: strip(WINDOW[0], WINDOW[1], t * 0.5),
    floor: box(x, foot, width, y + height - foot),
    bridges: both(left => box(left, foot - t * 0.8, t, t * 0.8)),
    // An opening with two slats.
    air:
      strip(VENT[0], VENT[1]) +
      both(left =>
        [1 / 3, 2 / 3]
          .map(k => at(VENT[0] + k * (VENT[1] - VENT[0])))
          .map(slat => line([left, slat], [left + t, slat]))
          .join('')
      )
  }
}

interface Look {
  colour: (part: SymbolPart) => string
  /** What a part is called and what it loses, for who cannot see it. */
  label: (part: SymbolPart) => string
  onHover: (part: SymbolPart | undefined, event: PointerEvent) => void
  onFocus: (part: SymbolPart | undefined) => void
}
export function drawSymbol(room: Room, { colour, label, onHover, onFocus }: Look, block = false) {
  const shapes = block ? outlinesOfBlock(room) : outlines(room)
  const nodes = drawn.map(part => {
    const node = s(
      'g.symbolPart',
      { 'data-part': part, role: 'img', tabindex: 0 },
      // A thin wall is hard to point at: what answers is wider than what is drawn.
      s('path.reach', { d: shapes[part] }),
      s('path.outline', { d: shapes[part] })
    )
    for (const type of ['pointerenter', 'pointermove'])
      node.addEventListener(type, event => onHover(part, event as PointerEvent))
    node.addEventListener('pointerleave', event => onHover(undefined, event as PointerEvent))
    node.addEventListener('focus', () => onFocus(part))
    node.addEventListener('blur', () => onFocus(undefined))
    return node
  })
  const repaint = () =>
    nodes.forEach((node, i) => {
      node.style.setProperty('--element-colour', colour(drawn[i]))
      node.setAttribute('aria-label', label(drawn[i]))
    })
  repaint()
  return { node: s('g.symbol', block ? s('path.storeys', { d: floorsOfBlock(room) }) : null, ...nodes), repaint }
}
