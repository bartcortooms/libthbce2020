// One side of a building, seen from the front, on a winter evening or on a summer day. It is drawn from what the file of
// a study holds: see study-shape.ts. The windows are lit in the evening, and by day they show the sky.
import { s } from './dom.ts'
import { palette } from './color.ts'
import type { Colour } from './color.ts'
import type { Facade, Pane } from './study-shape.ts'

/** The light that a facade stands in. */
export type Hour = 'dusk' | 'day'
/** Where a facade stands on the drawing: its left edge and the ground in pixels, and the pixels of a metre. */
export interface Spot {
  left: number
  ground: number
  scale: number
}
type Box = [x: number, y: number, width: number, height: number]

/** How far a sloping roof reaches past the walls, in metres. */
export const eaves = 0.35
/** The room between two volumes. */
const seam = 0.12
const topOf = ({ height, rise, roof }: Facade) => height + (roof === 'flat' ? 0.55 : rise)
/** A volume at its place in metres, from the left edge of the building. */
export interface Standing {
  facade: Facade
  x: number
  top: number
  /** Another one stands in front of it. */
  behind: boolean
}
/**
 * Where the volumes of a building stand, those at the back first. Two of the same height stand side by side. Otherwise the
 * higher one stands behind the other in the middle, so that each season shows a half of both.
 */
export function standingOf(facades: readonly Facade[]): Standing[] {
  const high = facades.map(topOf)
  if (Math.max(...high) < 1.12 * Math.min(...high)) {
    let x = 0
    return facades.map((facade, i) => {
      const at = x
      x += facade.width + seam
      return { facade, x: at, top: high[i], behind: false }
    })
  }
  const widest = Math.max(...facades.map(({ width }) => width))
  return facades
    .map((facade, i) => ({ facade, x: (widest - facade.width) / 2, top: high[i], behind: high[i] > Math.min(...high) }))
    .toSorted((a, b) => b.top - a.top)
}
export const widthOf = (facades: readonly Facade[]) =>
  Math.max(...standingOf(facades).map(({ facade, x }) => x + facade.width))
export const heightOf = (facades: readonly Facade[]) => Math.max(...facades.map(topOf))
/** How far a hipped roof draws in on each side, from the eaves to the ridge. */
const hipOf = ({ rise, width }: Facade) => Math.min(rise * 0.95, width * 0.36)
/** The top of the building at a place in metres from its left edge. */
export const topAt = (facades: readonly Facade[], at: number) =>
  Math.max(
    0,
    ...standingOf(facades).map(({ x, facade, top }) => {
      const { width, height, rise, roof } = facade,
        inside = Math.min(at - x, x + width - at),
        run = roof === 'gable' ? width / 2 : roof === 'flat' || roof === 'eaves' ? 0 : hipOf(facade)
      if (inside < -0.2) return 0
      return run > inside ? height + (rise * Math.max(0, inside)) / run : top
    })
  )

/** Each gradient of the drawing by its name. The names of a picture start with its own `id`. */
export function lightsOf(id: string) {
  const stop = ([offset, colour, opacity = 1]: [number, Colour, number?]) =>
      s('stop', { offset, 'stop-color': palette[colour], 'stop-opacity': opacity }),
    across = (name: string, box: [number, number, number, number], ...stops: [number, Colour, number?][]) =>
      s('linearGradient', { id: id + name, x1: box[0], y1: box[1], x2: box[2], y2: box[3] }, ...stops.map(stop))
  return [
    across('lit', [0, 0, 0, 1], [0, 'lit'], [1, 'lit-foot']),
    across(
      'pane',
      [0, 0, 1, 1],
      [0, 'day-pane'],
      [0.5, 'day-pane'],
      [0.51, 'day-sky'],
      [0.78, 'day-pane'],
      [1, 'day-pane']
    ),
    // The wall is darker towards the evening sky, and warmer towards the sun.
    across('dusk', [0, 0, 0, 1], [0, 'dusk-roof', 0.38], [0.7, 'dusk-roof', 0]),
    across('day', [0, 0, 1, 0], [0, 'sun', 0], [1, 'sun', 0.24]),
    across('dusksoil', [0, 0, 0, 1], [0, 'dusk-soil'], [1, 'dusk-soil', 0]),
    across('daysoil', [0, 0, 0, 1], [0, 'day-soil'], [1, 'day-soil', 0]),
    s(
      'filter',
      { id: id + 'blur', x: '-20%', y: '-20%', width: '140%', height: '140%' },
      s('feGaussianBlur', { stdDeviation: 7 })
    )
  ]
}

const num = (value: number) => value.toFixed(1)
/** A facade in one light. What has one colour is one path, so that a block with many windows stays light. */
function drawOne(facade: Facade, { left, ground, scale: k }: Spot, hour: Hour, id: string) {
  const { width, height, storeys, roof, rise, panes, homes } = facade,
    dusk = hour === 'dusk',
    [wall, cover] = (dusk ? ['dusk-wall', 'dusk-roof'] : ['day-wall', 'day-roof']) as [Colour, Colour],
    X = (x: number) => num(left + k * x),
    Y = (y: number) => num(ground - k * y),
    box = ([x, y, w, h]: Box) => `M${X(x)} ${Y(y)}H${X(x + w)}V${Y(y + h)}H${X(x)}Z`,
    fill = (d: string, colour: string, attrs = {}) => (d ? s('path', { d, fill: colour, ...attrs }) : null),
    dark = (d: string, opacity: number) => fill(d, palette.cast, { opacity }),
    line = (d: string, opacity: number) =>
      d ? s('path', { d, fill: 'none', stroke: palette.cast, 'stroke-width': 1, opacity }) : null,
    url = (name: string) => `url(#${id}${name})`,
    onWall: Box = [0, 0, width, height]

  /** The outline of the roof over the walls. */
  const outline = () => {
    const [from, to, top] = [-eaves, width + eaves, height + rise],
      hip = hipOf(facade)
    if (roof === 'gable') return `M${X(from)} ${Y(height - 0.1)}L${X(width / 2)} ${Y(top)}L${X(to)} ${Y(height - 0.1)}Z`
    const [a, b] = roof === 'eaves' ? [from, to] : [from + hip, to - hip]
    return `M${X(from)} ${Y(height)}L${X(a)} ${Y(top)}H${X(b)}L${X(to)} ${Y(height)}Z`
  }
  /** The rows of the covering, as thin lines from one edge of the roof to the other. */
  const rows = () => {
    if (roof === 'gable') return ''
    const count = Math.round((k * rise) / 7),
      hip = roof === 'eaves' ? 0 : hipOf(facade)
    return Array.from({ length: Math.max(0, count - 1) }, (_, i) => (i + 1) / count)
      .map(t => `M${X(-eaves + hip * t)} ${Y(height + rise * t)}H${X(width + eaves - hip * t)}`)
      .join('')
  }
  function roofNodes() {
    if (roof === 'flat') return [fill(box([-0.1, height - 0.05, width + 0.2, 0.6]), palette[cover])]
    if (roof === 'assumed')
      return [
        fill(outline(), palette[cover], {
          'fill-opacity': 0.2,
          stroke: palette[dusk ? 'soft' : 'faint'],
          'stroke-width': 1.1,
          'stroke-dasharray': '1.5 4.5',
          'stroke-linecap': 'round'
        }),
        fill(box([-0.1, height - 0.05, width + 0.2, 0.32]), palette[cover])
      ]
    // Under a gable the wall goes on up to the slopes.
    return roof === 'gable'
      ? [
          fill(outline(), palette[wall]),
          s('path', {
            d: `M${X(-eaves)} ${Y(height - 0.1)}L${X(width / 2)} ${Y(height + rise)}L${X(width + eaves)} ${Y(height - 0.1)}`,
            fill: 'none',
            stroke: palette[cover],
            'stroke-width': Math.max(3, 0.32 * k),
            'stroke-linejoin': 'round'
          })
        ]
      : [
          fill(outline(), palette[cover]),
          line(rows(), 0.12),
          dark(box([-eaves, height - 0.12, width + 2 * eaves, 0.14]), 0.32)
        ]
  }
  const frame = Math.min(0.07, 2.2 / k),
    all = (draw: (pane: Pane) => Box) => panes.map(pane => box(draw(pane))).join('')
  /** The glass of a window, in as many leaves as its width asks for. */
  const leaves = ({ x, y, width: w, height: h }: Pane) => {
    const count = Math.max(1, Math.round(w / 1.15)),
      own = (w - frame * (count + 1)) / count
    return Array.from({ length: count }, (_, i) =>
      box([x + frame + i * (own + frame), y + frame, own, h - 2 * frame])
    ).join('')
  }
  const shutters = panes.filter(({ shutter }) => shutter),
    sills = panes.filter(({ y, height: h }) => h < 2 && k > 9 && y > 0.3)
  return s(
    'g.facade',
    { 'data-hour': hour },
    ...roofNodes(),
    fill(box(onWall), palette[wall]),
    fill(box(onWall), url(hour)),
    line(
      Array.from({ length: storeys - 1 }, (_, i) => `M${X(0)} ${Y(((i + 1) * height) / storeys)}H${X(width)}`).join(''),
      0.1
    ),
    line(
      Array.from({ length: homes - 1 }, (_, i) => `M${X(((i + 1) * width) / homes)} ${Y(0)}V${Y(height)}`).join(''),
      0.3
    ),
    // The shadow of the roof, and that of each lintel: the sun stands high.
    dusk ? null : dark(box([0, height - 0.5, width, 0.5]), 0.1),
    dusk
      ? fill(
          all(({ x, y, width: w, height: h }) => [x, y, w, h]),
          palette.lit,
          {
            filter: url('blur'),
            opacity: 0.6,
            class: 'glow'
          }
        )
      : dark(
          all(({ x, y, width: w, height: h }) => [x - 0.12, y - 0.1, w + 0.12, h]),
          0.12
        ),
    fill(
      all(({ x, y, width: w, height: h }) => [x, y, w, h]),
      palette[cover]
    ),
    ...panes.map(pane => fill(leaves(pane), url(dusk ? 'lit' : 'pane'))),
    fill(shutters.map(({ x, y, width: w, height: h }) => box([x, y + h - 0.02, w, 0.2])).join(''), palette[cover]),
    dark(sills.map(({ x, y, width: w }) => box([x - 0.08, y - 0.08, w + 0.16, 0.08])).join(''), 0.28)
  )
}
/** The volumes of a building. One at the back is a little darker, so that the other stands out from it. */
export const drawFacades = (facades: readonly Facade[], { left, ground, scale }: Spot, hour: Hour, id: string) =>
  standingOf(facades).flatMap(({ facade, x, top, behind }) => [
    drawOne(facade, { left: left + scale * x, ground, scale }, hour, id),
    ...(behind
      ? [
          s('rect', {
            x: left + scale * (x - 0.1),
            y: ground - scale * top,
            width: scale * (facade.width + 0.2),
            height: scale * top,
            fill: palette.cast,
            opacity: 0.1
          })
        ]
      : [])
  ])
