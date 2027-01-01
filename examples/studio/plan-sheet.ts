// The sheet of the plan editor: walls as thick as they are, windows as gaps in them, a grid of metres and the north.
import { s } from './dom.ts'
import { L, n } from './i18n.ts'
import {
  againstOf,
  along,
  areaOf,
  boxOf,
  closing,
  ends,
  indexOf,
  innerOf,
  inside,
  known,
  lengthOf,
  metres,
  outward,
  sideOf,
  trace,
  thickOf
} from './plan-house.ts'
import { openOf } from './plan-open.ts'
import { cornersOf, placedOn } from './plan-garage.ts'
import { pergolaCorners } from './plan-pergola.ts'
import { gable, inRoof } from './plan-openings.ts'
import { hasLetters, letterOf, paneWords } from './plan-panes-panel.ts'
import { kindName, spotName, wallName } from './plan-words.ts'
import { desk, levelNow, roomNow, seen } from './plan-state.ts'
import { isJoined, joinedSpan, onCompass } from './own.ts'
import { soilOn } from './plan-soil.ts'
import { blocksOf } from './shades.ts'
import { bandOf, stripsOf } from './soil.ts'
import type { Against, Floor, Garage, Opening, Plan, XY } from './plan-house.ts'

/** Room around the house for its lengths, in pixels. */
const margin = 46
interface Frame {
  W: number
  H: number
  k: number
  x: (value: number) => number
  y: (value: number) => number
}
export let frame: Frame = { W: 1, H: 1, k: 1, x: value => value, y: value => value }
/** While a part in front or on the left goes out, the house begins further that way. The rest of it stays where it is on screen. */
const origin: [number, number] = [0, 0]
export const setOrigin = (x: number, y: number) => {
  origin[0] = x
  origin[1] = y
}
export const spotOf = ([x, y]: XY): XY => [frame.x(x + origin[0]), frame.y(y + origin[1])]
const line = (points: XY[]) => 'M' + points.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join('L')
const area = (points: readonly XY[]) => line(points.map(spotOf)) + 'Z'
/** Where the north stands on the sheet. */
export const dial = () => ({ x: frame.W - 26, y: 30 })

/** The metres on screen. While something is pulled the scale stays. */
export function fitFrame(W: number, H: number, walking = desk.walk?.legs) {
  setOrigin(0, 0)
  const { plan } = seen(),
    points = walking
      ? [...trace(walking), ...trace([...walking, ...(closing(walking) ?? [])])]
      : // Both floors have one scale, so the house keeps its place from one to the other.
        [
          ...plan.pts,
          ...(cornersOf(plan) ?? []),
          ...(placedOn(plan, plan.sunspace) ?? []),
          ...pergolaCorners(plan).flat()
        ],
    { x0, x1, y0, y1 } = boxOf(points),
    // A walk that begins has a sheet of ten metres before it.
    wide = Math.max(x1 - x0, walking ? 10 : 4),
    high = Math.max(y1 - y0, walking ? 8 : 4),
    k = Math.min((W - 2 * margin) / wide, (H - 2 * margin) / high, 60)
  frame = { W, H, k, x: value => W / 2 + (value - (x0 + x1) / 2) * k, y: value => H / 2 - (value - (y0 + y1) / 2) * k }
}

// ---- Words
export const facing = (front: number) =>
  [
    L('au sud', 'south'),
    L('au sud-ouest', 'south-west'),
    L('à l’ouest', 'west'),
    L('au nord-ouest', 'north-west'),
    L('au nord', 'north'),
    L('au nord-est', 'north-east'),
    L('à l’est', 'east'),
    L('au sud-est', 'south-east')
  ][Math.round(front / 45) % 8]
/** Where a wall looks, clockwise from the south. */
export function bearingOf(plan: Floor, i: number, front: number) {
  const [x, y] = outward(plan, i)
  return ((((Math.atan2(-x, -y) * 180) / Math.PI + front) % 360) + 360) % 360
}

// ---- What is drawn
/** A line for each metre, so that a drawing has a size before it has a figure. */
function grid() {
  const { W, H, k, x, y } = frame,
    lines: string[] = []
  for (let i = Math.ceil(-x(0) / k); x(i) < W; i++) lines.push(`M${x(i).toFixed(1)} 0V${H}`)
  for (let i = Math.floor(y(0) / k); y(i) < H; i--) lines.push(`M0 ${y(i).toFixed(1)}H${W}`)
  return s('path.planGrid', { d: lines.join('') })
}
/** What makes a part of the plan answer to the pointer and to the keyboard. */
const handle = (grab: string, id: string | number, on: boolean, label: string) => ({
  'data-grab': grab,
  'data-id': id,
  'data-key': 'plan-' + grab + '-' + id,
  tabindex: 0,
  role: 'button',
  'aria-pressed': String(on),
  'aria-label': label
})
/** A point beside a wall: metres along it, and into the house. */
export function beside(plan: Floor, i: number) {
  const [a] = ends(plan, i),
    t = along(plan, i),
    o = outward(plan, i)
  return (u: number, v: number): XY => spotOf([a[0] + t[0] * u - o[0] * v, a[1] + t[1] * u - o[1] * v])
}
/** A window in the slope, seen from above, with the line it turns on. */
function lyingShape(plan: Floor, opening: Opening) {
  const { at, w } = opening,
    { from, to } = inRoof(opening, roomNow()),
    spot = beside(plan, indexOf(plan, opening.wall)),
    box = line([spot(at, from), spot(at + w, from), spot(at + w, to), spot(at, to)]) + 'Z',
    middle = (from + to) / 2
  return [
    s('path.gap', { d: box }),
    s('path.jamb', { d: box }),
    s('path.pane', { d: line([spot(at, middle), spot(at + w, middle)]) }),
    s('path.hit', { d: box })
  ]
}
/** What stands out of the wall at an opening, seen from above. */
function shadeShape(plan: Floor, opening: Opening) {
  const { at: start, w: width, h: height, sill, shades, wall } = opening,
    i = indexOf(plan, wall)
  if (!shades) return
  return blocksOf(
    { ...{ start, width, height, sill, shades } },
    plan.pts[i],
    plan.pts[(i + 1) % plan.pts.length],
    outward(plan, i)
  ).map(({ outline }) => s('path.planShade', { d: line(outline.map(([x, y]) => spotOf([x, y]))) + 'Z' }))
}
/** The gap of an opening in its wall, with its leaves. */
function wallShape(plan: Floor, { wall, at, w, kind }: Opening) {
  const thick = thickOf(plan),
    spot = beside(plan, indexOf(plan, wall)),
    end = at + w,
    path = (from: number, to: number, v: number) => line([spot(from, v), spot(to, v)]),
    box = (u0: number, u1: number, v0: number, v1: number) =>
      line([spot(u0, v0), spot(u1, v0), spot(u1, v1), spot(u0, v1)]) + 'Z',
    radius = w * frame.k,
    pane =
      kind === 'door'
        ? // The leaf stands open into the house.
          line([spot(at, thick), spot(at, thick + w)]) + `A${radius} ${radius} 0 0 1 ${spot(end, thick).join(' ')}`
        : kind === 'bay'
          ? path(at, at + w * 0.54, thick * 0.37) + path(at + w * 0.46, end, thick * 0.63)
          : path(at, end, thick / 2)
  return [
    s('path.gap', { d: box(at, end, -0.02, thick + 0.02) }),
    s('path.jamb', { d: line([spot(at, 0), spot(at, thick)]) + line([spot(end, 0), spot(end, thick)]) }),
    s('path.pane', { d: pane }),
    s('path.hit', { d: box(at, end, -0.1, thick + 0.1) })
  ]
}
function openingShape(plan: Floor, opening: Opening) {
  const { id, wall, w, h, kind, assumed } = opening,
    on = desk.chosen?.kind === 'opening' && desk.chosen.id === id
  return s(
    'g.planOpening',
    {
      class: [kind === 'door' ? 'door' : '', assumed ? 'guess' : '', on ? 'on' : ''].join(' '),
      ...handle(
        'opening',
        id,
        on,
        `${kindName(kind)}${assumed ? L(', supposée', ', assumed') : ''}, ${metres(w)} × ${metres(h)} m${paneWords(opening)}, ${spotName(plan, indexOf(plan, wall), kind).toLowerCase()}. ` +
          L('Flèches pour la déplacer.', 'Arrows move it.')
      )
    },
    shadeShape(plan, opening),
    (kind === 'roof' ? lyingShape : wallShape)(plan, opening)
  )
}
/** How far inside the wall the place of a chosen opening is written. */
export const placeDepth = (plan: Floor, opening: Opening) => {
  const { wall, kind } = opening
  if (kind === 'roof') return inRoof(opening, roomNow()).to + 15 / frame.k
  const doors = openingsHere(plan).filter(item => item.kind === 'door' && item.wall === wall)
  // Clear of the doors that stand open on this wall.
  return thickOf(plan) + Math.max(0, ...doors.map(({ w }) => w + 0.1)) + (hasLetters() ? 26 : 15) / frame.k
}
/** The place of a chosen opening on its wall: what is left on each side of it. */
function placeLines(plan: Floor, opening: Opening) {
  const i = indexOf(plan, opening.wall),
    spot = beside(plan, i),
    depth = placeDepth(plan, opening),
    marks = [0, opening.at, opening.at + opening.w, lengthOf(plan, i)],
    tick = 4 / frame.k,
    upright = Boolean(along(plan, i)[1])
  return s(
    'g.planPlace',
    s('path', {
      d:
        line([spot(0, depth), spot(marks[3], depth)]) +
        marks.map(u => line([spot(u, depth - tick), spot(u, depth + tick)])).join('')
    }),
    [0, 1, 2].map(k => {
      const size = marks[k + 1] - marks[k],
        [x, y] = spot((marks[k] + marks[k + 1]) / 2, depth + 10 / frame.k)
      if (size * frame.k < 28) return null
      return s(
        'text',
        { x, y: y + 4, 'text-anchor': 'middle', ...(upright ? { transform: `rotate(-90 ${x} ${y})` } : {}) },
        metres(size)
      )
    })
  )
}
/** How far a grip can be taken from its middle, in pixels. */
const grip = 20
/** The part of the chosen wall that can be pushed: marked on it, with a grip at each end. */
function partShapes(plan: Floor) {
  const { part, chosen, pulled } = desk,
    i = chosen?.kind === 'wall' ? indexOf(plan, chosen.id) : -1
  if (!part || i < 0 || pulled) return null
  const spot = beside(plan, i),
    thick = thickOf(plan),
    [x, y] = spot((part.from + part.to) / 2, thick / 2),
    upright = Boolean(along(plan, i)[1]),
    arrow = (sign: number) => `M${-5} ${sign * 9}L0 ${sign * 16}L5 ${sign * 9}`
  return [
    s(
      'g.planPart',
      {
        ...handle(
          'part',
          'part',
          true,
          L('Partie du mur. Flèches pour la pousser.', 'Part of the wall. Arrows push it.')
        ),
        style: { cursor: upright ? 'ew-resize' : 'ns-resize' }
      },
      s('path.band', {
        d: line([spot(part.from, 0), spot(part.to, 0), spot(part.to, thick), spot(part.from, thick)]) + 'Z'
      }),
      s('path.hit', { d: line([spot(part.from, thick / 2), spot(part.to, thick / 2)]) }),
      s('path.planPartWay', {
        d: arrow(1) + arrow(-1),
        transform: `translate(${x} ${y})` + (upright ? ' rotate(90)' : '')
      })
    ),
    ...[part.from, part.to].map((u, k) => {
      const [cx, cy] = spot(u, thick / 2),
        // Of a narrow part the grips reach outwards, so that its middle still takes the pull.
        over = Math.max(0, grip / frame.k - (part.to - part.from) / 6),
        [hx, hy] = spot(k ? u + over : u - over, thick / 2)
      return s(
        'g.planCorner.on',
        {
          ...handle(
            'partEnd',
            k,
            false,
            k ? L('Fin de la partie', 'End of the part') : L('Début de la partie', 'Start of the part')
          ),
          style: { cursor: upright ? 'ns-resize' : 'ew-resize' }
        },
        s('circle.hit', { cx: hx, cy: hy, r: grip }),
        s('rect.dot', { x: cx - 5, y: cy - 5, width: 10, height: 10 })
      )
    })
  ]
}
function wallShapes(plan: Floor) {
  const within = innerOf(plan),
    sure = known(plan),
    count = plan.pts.length,
    nodes: SVGElement[] = [s('path.planInside', { d: area(within) })]
  plan.pts.forEach((p, i) => {
    const j = (i + 1) % count,
      { id, joined } = plan.walls[i],
      on = desk.chosen?.kind === 'wall' && desk.chosen.id === id && !desk.part,
      out = outward(plan, i),
      far = ([x, y]: XY): XY => [x + out[0] * 0.9, y + out[1] * 0.9]
    if (joined) {
      const { described, plan: ground } = seen(),
        // The two ends of the joined house, on the line of this wall.
        [from, to] = joinedSpan(described.answers, sideOf(plan, i), ground.pts).map((at): XY => (out[0] ? [p[0], at] : [at, p[1]])) // prettier-ignore
      nodes.push(s('path.planJoined', { d: area([from, to, far(to), far(from)]) }))
    }
    nodes.push(
      s(
        'g.planWall',
        {
          class: (sure[i] ? '' : 'guess ') + (on ? 'on' : ''),
          ...handle(
            'wall',
            id,
            on,
            `${wallName(plan, i)}, ${metres(lengthOf(plan, i))} m${sure[i] ? '' : L(', longueur supposée', ', assumed length')}. ` +
              L('Flèches pour le déplacer.', 'Arrows move it.')
          ),
          style: { cursor: out[0] ? 'ew-resize' : 'ns-resize' }
        },
        s('path.band', { d: area([p, plan.pts[j], within[j], within[i]]) }),
        s('path.hit', { d: line([p, plan.pts[j]].map(spotOf)) })
      )
    )
  })
  nodes.push(s('path.planEdge', { d: area(plan.pts) + area(within), class: sure.every(Boolean) ? '' : 'guess' }))
  return nodes
}
const cornerShapes = (plan: Floor) =>
  plan.pts.map((point, i) => {
    const [x, y] = spotOf(point),
      on = desk.chosen?.kind === 'corner' && desk.chosen.at === i
    return s(
      'g.planCorner',
      {
        class: on ? 'on' : '',
        ...handle(
          'corner',
          i,
          on,
          L('Coin ', 'Corner ') + (i + 1) + (inside(plan, i) ? L(', rentrant', ', inside') : '')
        )
      },
      s('circle.hit', { cx: x, cy: y, r: 14 }),
      s('rect.dot', { x: x - 4, y: y - 4, width: 8, height: 8 })
    )
  })
/** The middle of the widest place in the house, for its area, in metres. */
export function heart(plan: Floor): XY {
  const { x0, x1, y0, y1 } = boxOf(plan.pts),
    walls = plan.pts.map((_, i) => boxOf(ends(plan, i))),
    // Of places as wide, the one nearest the middle.
    worth = (x: number, y: number) => {
      const crossed = walls.filter(wall => wall.x0 === wall.x1 && wall.x0 > x && y > wall.y0 && y < wall.y1).length,
        room = Math.min(
          ...walls.map(wall =>
            Math.max(Math.max(wall.x0 - x, x - wall.x1, 0) / 3, Math.max(wall.y0 - y, y - wall.y1, 0) / 1.5)
          )
        )
      return crossed % 2 ? Math.min(room, 1.4) - Math.hypot(x - (x0 + x1) / 2, y - (y0 + y1) / 2) / 1000 : -Infinity
    },
    spots = Array.from({ length: 23 * 23 }, (_, k): XY => [
      x0 + ((x1 - x0) * ((k % 23) + 1)) / 24,
      y0 + ((y1 - y0) * (Math.floor(k / 23) + 1)) / 24
    ])
  return spots.reduce((best, spot) => (worth(...spot) > worth(...best) ? spot : best))
}
function areaWords(plan: Floor) {
  const [x, y] = spotOf(heart(plan))
  return s(
    'g.planArea',
    s('text', { x, y, 'text-anchor': 'middle' }, n(areaOf(innerOf(plan)), 0) + ' m²'),
    s('text.small', { x, y: y + 15, 'text-anchor': 'middle' }, L('entre les murs', 'between the walls'))
  )
}
/** The other floor, and the garage: what this one stands on or under. */
function outlines(plan: Plan, floor: Floor) {
  const below = floor !== plan,
    garage = cornersOf(plan),
    sunspace = placedOn(plan, plan.sunspace)
  return [
    below ? s('path.planOther', { d: area(plan.pts) }) : null,
    garage && desk.upstairs ? s('path.planOther', { d: area(garage) }) : null,
    sunspace && desk.upstairs ? s('path.planOther', { d: area(sunspace) }) : null,
    ...(desk.upstairs ? pergolaCorners(plan).map(corners => s('path.planOther', { d: area(corners) })) : []),
    ...(below || desk.upstairs ? [] : ground())
  ]

  /** Soil against a wall: a strip outside it. */
  function ground() {
    const soil = soilOn(plan, i => isJoined(seen().described.answers, plan, i)),
      heights = plan.walls.map((_, i) => soil.find(({ wall }) => wall === i)?.height ?? 0)
    return stripsOf(plan.pts, heights, garage).map(strip => s('path.planSoil', { d: area(bandOf(strip, 0.5) as XY[]) }))
  }
}
/** Its doors and windows, as lines in its walls. */
const garagePanes = ({ openings = [] }: Garage, corners: XY[]) =>
  openings.map(({ side, at, w }) => {
    const [a, b] = [corners[side], corners[(side + 1) % 4]],
      long = Math.hypot(b[0] - a[0], b[1] - a[1]),
      spot = (u: number): XY => [a[0] + ((b[0] - a[0]) * u) / long, a[1] + ((b[1] - a[1]) * u) / long]
    return s('path.pane', { d: line([spotOf(spot(at)), spotOf(spot(at + w))]) })
  })
function besideShape(plan: Plan, kind: Against, n = 0) {
  const item = againstOf(plan, kind, n),
    corners = placedOn(plan, item),
    name = { garage: 'Garage', sunspace: L('Véranda', 'Sunspace'), pergola: 'Pergola' }[kind]
  if (!item || !corners || desk.upstairs) return null
  const { x0, x1, y0, y1 } = boxOf(corners.map(spotOf)),
    [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2],
    size = `${metres(item.w)} × ${metres(item.d)}`,
    { chosen } = desk,
    on = chosen?.kind === kind && (chosen.kind !== 'pergola' || chosen.at === n)
  return s(
    'g.planGarage' + { garage: '', sunspace: '.glazed', pergola: '.glazed.airy' }[kind],
    {
      class: (item.assumed ? 'guess ' : '') + (on ? 'on' : ''),
      ...handle(
        kind,
        kind === 'pergola' ? n : kind,
        on,
        name +
          (item.assumed ? L(', supposé', ', assumed') : '') +
          `, ${size} m. ` +
          L('Flèches pour le déplacer.', 'Arrows move it.')
      )
    },
    s('path.body', { d: area(corners) }),
    kind === 'garage' ? garagePanes(plan.garage!, corners) : null,
    s('text', { x, y: y - 2, 'text-anchor': 'middle' }, name.toLowerCase()),
    s('text.small', { x, y: y + 14, 'text-anchor': 'middle' }, size)
  )
}
function walkShape() {
  const { legs } = desk.walk!,
    points = trace(legs).map(spotOf),
    rest = closing(legs) ?? [],
    back = rest.length
      ? trace([...legs, ...rest])
          .map(spotOf)
          .slice(legs.length)
      : [],
    [here] = points.slice(-1),
    text = (a: XY, b: XY, length: number, kind = '') => {
      const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      return s(
        'text',
        {
          ...{ class: kind, x, y: y - 9, 'text-anchor': 'middle' },
          ...(Math.abs(a[0] - b[0]) < 0.01 ? { transform: `rotate(-90 ${x} ${y})` } : {})
        },
        metres(length)
      )
    }
  return [
    s('path.planWalk', { d: line(points) }),
    back.length ? s('path.planBack', { d: line(back) }) : null,
    legs.map(({ length }, i) => text(points[i], points[i + 1], length)),
    rest.map(({ length }, i) => text(back[i], back[i + 1], length, 'guess')),
    s('circle.planFrom', { cx: points[0][0], cy: points[0][1], r: 4 }),
    s('circle.planHere', { cx: here[0], cy: here[1], r: 6 })
  ]
}
function northDial() {
  const { own, answers } = seen().described,
    { front } = answers,
    given = own.front !== undefined,
    { x, y } = dial()
  return s(
    'g.planNorth',
    {
      ...handle('north', 'north', false, L('Le nord', 'North')),
      class: (desk.chosen?.kind === 'north' ? 'on ' : '') + (given ? '' : 'guess'),
      transform: `translate(${x} ${y})`,
      role: 'slider',
      'aria-pressed': undefined,
      'aria-valuemin': 0,
      'aria-valuemax': 355,
      'aria-valuenow': onCompass(front),
      'aria-valuetext': L(
        `Le devant regarde ${facing(front)}, ${onCompass(front)}°${given ? '' : ', supposé'}`,
        `The front faces ${facing(front)}, ${onCompass(front)}°${given ? '' : ', assumed'}`
      )
    },
    s('circle.hit', { r: 24 }),
    s('circle.dial', { r: 17 }),
    s(
      'g',
      { transform: `rotate(${-front})` },
      s('path', { d: 'M0 -14L4.5 6L0 2.5L-4.5 6Z' }),
      s('text', { y: -17, 'text-anchor': 'middle', transform: `rotate(${front} 0 -21)` }, 'N')
    )
  )
}
/** The openings of the level on screen. Those on a wall of a joined house wait until it is gone. */
export const openingsHere = (plan: Floor) =>
  plan.openings.filter(({ level, wall }) => level === levelNow() && !plan.walls[indexOf(plan, wall)].joined)
/** Under the slopes only the two gables take a window. */
export const takesOpenings = (plan: Floor, i: number) =>
  !plan.walls[i].joined && (levelNow() !== 'slopes' || gable(plan, i))
/** The two walls under a slope over heated rooms. */
export const underRoof = (plan: Floor, i: number) => !plan.walls[i].joined && levelNow() === 'slopes' && !gable(plan, i)
/** The ridge, for the windows that stand in the slopes on each side of it. */
function ridgeLine(plan: Floor) {
  const { x0, x1, y0, y1 } = boxOf(plan.pts),
    thick = thickOf(plan),
    level = x1 - x0 >= y1 - y0,
    [from, to] = level ? [x0, x1] : [y0, y1],
    middle = (from + to) / 2,
    // The words of the area stand in the middle.
    gap = (level ? 52 : 26) / frame.k,
    at = (u: number) => spotOf(level ? [u, (y0 + y1) / 2] : [(x0 + x1) / 2, u])
  return s('path.planOther', {
    d: line([at(from + thick), at(middle - gap)]) + line([at(middle + gap), at(to - thick)])
  })
}

/** Where words stand inside a wall, `deep` pixels from it: beside an upright one, over or under a level one. */
function besideWall(floor: Floor, i: number, u: number, deep: number) {
  const out = outward(floor, i),
    [x, y] = beside(floor, i)(u, thickOf(floor))
  return {
    x: x - out[0] * deep,
    // The sheet counts down.
    y: y + (out[1] ? (out[1] < 0 ? -deep - 1 : deep + 9) : 4),
    'text-anchor': out[0] ? (out[0] > 0 ? 'end' : 'start') : 'middle'
  }
}
/** The letter of the glazing beside each window, once the house has two kinds. */
const paneLetters = (floor: Floor) =>
  openingsHere(floor).map(opening => {
    const letter = letterOf(seen().plan, opening)
    return letter
      ? s('text.planU', besideWall(floor, indexOf(floor, opening.wall), opening.at + opening.w / 2, 7), letter)
      : null
  })
/** Inside each wall that has an insulation of its own: its U. */
const insulationWords = (floor: Floor) =>
  floor.walls.map(({ u, joined }, i) => {
    if (!u || joined) return null
    const middle = lengthOf(floor, i) / 2,
      // Clear of the letter of a window there.
      met = openingsHere(floor).some(
        opening =>
          letterOf(seen().plan, opening) &&
          indexOf(floor, opening.wall) === i &&
          Math.abs(opening.at + opening.w / 2 - middle) * frame.k < 32
      )
    return s('text.planU', besideWall(floor, i, middle, met ? 21 : 7), 'U ' + n(u, 2))
  })
/** The rooms without a ceiling, tinted between the walls, with their words clear of those of the area. */
function openShape(plan: Plan, floor: Floor) {
  const { storeys, roof } = seen().described.answers,
    at = roof === 'attic' && (desk.upstairs || storeys === 'one') ? openOf(floor, plan.open) : undefined
  if (!at) return null
  const part = boxOf(at.corners),
    room = boxOf(innerOf(floor)),
    [x0, x1] = [Math.max(part.x0, room.x0), Math.min(part.x1, room.x1)],
    [y0, y1] = [Math.max(part.y0, room.y0), Math.min(part.y1, room.y1)],
    [x, y] = spotOf([(x0 + x1) / 2, (y0 + y1) / 2]),
    [u, v] = spotOf(heart(floor)),
    near = Math.abs(x - u) < 90 && Math.abs(y - v) < 34,
    down = near ? v + 42 : y
  return s(
    'g.planOpen',
    { class: plan.open!.assumed ? 'guess' : '' },
    s('path', { d: area([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) }), // prettier-ignore
    (x1 - x0) * frame.k > 84 && down < frame.y(y0) - 6
      ? s('text.small', { x, y: down, 'text-anchor': 'middle' }, L('sans plafond', 'no ceiling'))
      : null
  )
}

export function drawSheet(svg: SVGElement) {
  const { W, H } = frame,
    nodes: (SVGElement | null | readonly (SVGElement | null | SVGElement[])[])[] = [grid()]
  if (desk.walk) nodes.push(walkShape())
  else {
    const { plan, floor } = seen(),
      here = openingsHere(floor),
      { chosen, guide } = desk,
      held = chosen?.kind === 'opening' ? here.find(({ id }) => id === chosen.id) : undefined
    nodes.push(
      outlines(plan, floor),
      besideShape(plan, 'garage'),
      besideShape(plan, 'sunspace'),
      (plan.pergolas ?? []).map((_, n) => besideShape(plan, 'pergola', n)),
      wallShapes(floor),
      levelNow() === 'slopes' ? ridgeLine(floor) : null,
      openShape(plan, floor),
      areaWords(floor),
      insulationWords(floor),
      paneLetters(floor),
      cornerShapes(floor),
      here.map(opening => openingShape(floor, opening)),
      held ? placeLines(floor, held) : null,
      partShapes(floor),
      guide
        ? s('path.planGuide', { d: guide.axis ? `M0 ${frame.y(guide.at)}H${W}` : `M${frame.x(guide.at)} 0V${H}` })
        : null,
      northDial()
    )
  }
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`)
  const active = document.activeElement as unknown as SVGElement | null,
    focus = active && svg.contains(active) ? active.dataset.key : undefined
  svg.replaceChildren(...(nodes.flat(3).filter(Boolean) as SVGElement[]))
  if (focus) svg.querySelector<SVGElement>(`[data-key="${focus}"]`)?.focus({ preventScroll: true })
}
