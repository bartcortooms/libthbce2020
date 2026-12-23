// The heat of a season on the opened house: each flow crosses the part it belongs to. The sun comes in through the glass
// and falls on the floor, people and heating warm the rooms from inside, and the rest leaves through roof, walls,
// windows, duct and slab. All flows of both seasons have one scale. A candidate beside `flow.ts`: see `opened`.
import { s, tooltip } from './dom.ts'
import { L, n, signed } from './i18n.ts'
import { pathNames } from './budget.ts'
import { palette } from './color.ts'
import {
  balance,
  blend,
  darkest,
  density,
  flowTip,
  fullest,
  houseView,
  incoming,
  partOf,
  planOf,
  seasonsOf,
  settings,
  windowSun
} from './house-parts.ts'
import { drawHouse } from './house3d.ts'
import { seat } from './labels.ts'
import { openScene } from './open-scene.ts'
import { animate, ease, isRange, text } from './tools.ts'
import type { Part, Path } from './budget.ts'
import type { Colour } from './color.ts'
import type { Balance, Plan } from './house-parts.ts'
import type { Box, Place } from './labels.ts'
import type { Massing, Point } from './model.ts'
import type { Offered } from './options.ts'
import type { Crossing, Stage } from './open-scene.ts'
import type { NeedRun } from './types.ts'

const tones: Partial<Record<Path, Colour>> = {
  sun: 'beam',
  opaque: 'beam',
  internal: 'people',
  storage: 'mark',
  heating: 'heating',
  cooling: 'cooling'
}
/** The flows in the order in which their names look for a place: those with the least choice first. */
const all: Path[] = [
  'sun',
  'heating',
  'cooling',
  'internal',
  'air',
  'roof',
  'windows',
  'walls',
  'floor',
  'bridges',
  'opaque',
  'storage'
]
/** The height of the sun in the middle of a day of each season, about: it says which way the light falls, no more. */
const altitudes = { winter: 0.44, summer: 0.95 }
/** A house for a study that gives areas and no plan. */
const sketch: Massing = {
  footprint: [
    [0, 0],
    [10, 0],
    [10, 8.5],
    [0, 8.5]
  ],
  faces: ['south', 'east', 'north', 'west'],
  height: 2.7,
  windows: [
    [0, 3, 4, 0.15, 2.05],
    [1, 3.4, 1.7, 0.9, 1.25],
    [2, 4, 2, 0.9, 1.25],
    [3, 3.4, 1.7, 0.9, 1.25]
  ].map(([edge, start, width, sill, height], index) => ({
    index,
    edge,
    start,
    width,
    sill,
    height,
    areaM2: width * height
  })),
  rotation: 0,
  schematic: true
}

/** One arrow on the drawing: from where to where, and the share of its path that it carries. */
interface Arrow {
  from: Point
  to: Point
  share: number
  /** The sun behind a far wall is seen above the house and through the glass. */
  behind?: Point[]
  blunt?: boolean
}
interface Name {
  x: number
  y: number
  anchor: 'start' | 'middle' | 'end'
}

const kwhOf = (value: number, narrow: boolean) => n(Math.abs(value), 0) + (narrow ? '' : ' kWh')
const far = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])
const plus = (p: Point, way: Point, metres: number): Point => [p[0] + way[0] * metres, p[1] + way[1] * metres]
const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const unit = ([x, y]: Point): Point => {
  const length = Math.hypot(x, y) || 1
  return [x / length, y / length]
}

/** The outline of an arrow of a thickness. Its head stands out a little, so that a thin one still points somewhere. */
export function arrow({ from, to, blunt }: Pick<Arrow, 'from' | 'to' | 'blunt'>, thick: number) {
  const way = unit([to[0] - from[0], to[1] - from[1]]),
    side: Point = [-way[1], way[0]],
    w = thick / 2,
    head = blunt ? 0 : Math.min(5 + w * 0.6, far(from, to) * 0.6),
    neck = plus(to, way, -head),
    wing = w + 2.5,
    points = blunt
      ? [plus(from, side, w), plus(to, side, w), plus(to, side, -w), plus(from, side, -w)]
      : [
          plus(from, side, w),
          plus(neck, side, w),
          plus(neck, side, wing),
          to,
          plus(neck, side, -wing),
          plus(neck, side, -w),
          plus(from, side, -w)
        ]
  return 'M' + points.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z'
}
/** What an arrow covers, as a row of small boxes. */
function boxesOf({ from, to }: Arrow, thick: number): Box[] {
  const count = Math.max(2, Math.ceil(far(from, to) / 9)),
    half = Math.max(3, thick / 2)
  return Array.from({ length: count + 1 }, (_, i): Box => {
    const [x, y] = mix(from, to, i / count)
    return [x - half, y - half, x + half, y + half]
  })
}

/** The far or near side through which windows or walls are shown to lose heat: in sight, and going out sideways. */
const best = <Item extends Crossing>(items: Item[], but: (item: Item) => number) =>
  items.length
    ? items.reduce((a, b) => {
        const worth = (item: Item) => (item.near ? 1.6 : 0) + Math.abs(item.out[0]) - but(item)
        return worth(b) > worth(a) + 1e-9 ? b : a
      })
    : undefined

/** Where every flow crosses the house, in the pixels of the picture. `suns` is the share of the sun of each window. */
function arrowsOf(
  { openings, walls, roof, duct, warmed, floor, mass, joints, bright, person, heater, up }: Stage,
  suns: number[] | undefined,
  { put, k, reach, altitude, W }: { put: (p: Point) => Point; k: number; reach: number; altitude: number; W: number }
) {
  const lift = (p: Point, from: number, to: number): Arrow => ({
      from: put([p[0], p[1] - from * up]),
      to: put([p[0], p[1] - to * up]),
      share: 1
    }),
    up1 = (p: Point, before: number): Arrow => {
      const [x, y] = put(p)
      return { from: [x, y + before], to: [x, y - reach], share: 1 }
    },
    through = ({ at, out }: Crossing, length = reach): Arrow => {
      const way = unit(out),
        start = put(at)
      return { from: plus(start, way, -reach * 0.3), to: plus(start, way, length), share: 1 }
    },
    arrows: Partial<Record<Path, Arrow[]>> = {}

  // The sun of each side goes through its largest window in sight, with the share of all the windows of that side.
  const sides = [...new Set(openings.map(item => item.edge))].map(edge => {
      const own = openings.filter(item => item.edge === edge),
        span = (item: Stage['openings'][number]) => far(item.pane[0], item.pane[1]) * far(item.pane[1], item.pane[2]),
        shown = own.reduce((a, b) => (((b.hidden ? 0 : 1) - (a.hidden ? 0 : 1) || span(b) - span(a)) > 0 ? b : a))
      return { shown, share: suns ? own.reduce((sum, item) => sum + (suns[item.index] ?? 0), 0) : 0 }
    }),
    sunny = (sides.find(side => side.shown.edge === bright) ?? sides[0])?.shown
  // Where the budget counts all windows together, the sun comes in where most of it falls.
  if (!suns) for (const side of sides) side.share = side.shown === sunny ? 1 : 0
  arrows.sun = sides.flatMap(({ shown, share }) => {
    if (!share) return []
    // The brightest side takes its sun from the edge of the picture, the others from close by.
    const main = share === Math.max(...sides.map(side => side.share)),
      // From the viewer's side a low sun would lie flat on the drawing.
      { from, to } = shown.ray(shown.near ? Math.max(altitude, 0.85) : altitude, 1),
      glass = put(shown.at),
      way = unit([from[0] - shown.at[0], from[1] - shown.at[1]]),
      edge = Math.min(
        way[1] < 0 ? (glass[1] + 30) / -way[1] : 1e4,
        way[0] < 0 ? glass[0] / -way[0] + 30 : (W - glass[0]) / (way[0] || 1e-6) + 30
      ),
      out = plus(glass, way, main ? edge : Math.min(edge, reach * 1.5)),
      behind = shown.near ? undefined : shown.pane.map(put)
    return [{ from: out, to: put(to), share, ...(behind ? { behind } : {}) }]
  })
  const window = best(openings, item => (item.edge === sunny?.edge ? 1 : 0) + (item.hidden ? 3 : 0)),
    wall = best(walls, item => (item.edge === window?.edge ? 0.5 : 0) + (item.edge === sunny?.edge ? 0.9 : 0))
  if (window) arrows.windows = [through(window)]
  if (wall) arrows.walls = [through(wall)]
  // The junctions lose heat at the end of the house where least else goes on.
  const busy = [window?.at, wall?.at, sunny?.at].flatMap(p => (p ? [put(p)] : [])),
    away = ({ at }: Crossing) => Math.min(...busy.map(p => far(p, put(at)))),
    joint = joints.reduce((a, b) => (away(b) > away(a) ? b : a))
  arrows.bridges = [through(joint, reach * 0.8)]
  arrows.roof = [up1(roof, 9)]
  arrows.air = [up1(duct, 1)]
  const [x, y] = put(floor)
  arrows.floor = [{ from: [x, y - reach * 0.3], to: [x, y + reach * 0.72], share: 1 }]
  arrows.internal = [lift(person, 0.05, 2.35)]
  arrows.heating = [lift(heater, 0.05, 2)]
  arrows.cooling = [lift(heater, 2.1, 0.15)]
  arrows.storage = [lift(mass, 0.9, 0)]
  if (sunny) {
    const { from } = sunny.ray(altitude, 1),
      end = put(warmed),
      way = unit([from[0] - sunny.at[0], Math.min(from[1] - sunny.at[1], -0.3)])
    arrows.opaque = [{ from: plus(end, way, k * 1.7), to: end, share: 1 }]
  }
  return arrows
}
/** Paths whose arrow is drawn the way heat goes when it leaves the house. The others are drawn as it comes in. */
const leaving = (id: Path) => !['sun', 'opaque', 'internal', 'heating'].includes(id)

/** The places a name can take beside its arrow. */
function placesOf(id: Path, [first]: Arrow[], thick: number, w: number): (Place & { name: Name })[] {
  const { from, to } = first,
    half = thick / 2 + 6,
    at = (x: number, y: number, anchor: Name['anchor'], cost: number) => {
      const left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2
      return { name: { x, y, anchor }, cost, box: [left, y - 11, left + w, y + 18] as Box }
    },
    beside = (p: Point, cost: number) => [at(p[0] + half, p[1], 'start', cost), at(p[0] - half, p[1], 'end', cost + 4)],
    // Where all is taken, a name steps a little away from its arrow.
    apart = [0.15, 0.5, 0.85].flatMap(t =>
      [-24, 0, 24].flatMap(dy =>
        [14, 28].flatMap(dx => {
          const [x, y] = mix(from, to, t)
          return [
            at(x + half + dx, y + dy, 'start', 120 + dx + Math.abs(dy)),
            at(x - half - dx, y + dy, 'end', 120 + dx + Math.abs(dy))
          ]
        })
      )
    )
  if (id === 'sun') {
    const [dx, dy] = unit([to[0] - from[0], to[1] - from[1]]),
      wide = half / Math.max(0.35, Math.abs(dy)) + Math.abs(dx) * 8
    return [
      ...[0.22, 0.3, 0.38, 0.46, 0.54].flatMap((t, i) => {
        const [x, y] = mix(from, to, t)
        return [at(x - wide, y, 'end', i * 30), at(x + wide, y, 'start', i * 30 + 10)]
      }),
      ...apart
    ]
  }
  if (['heating', 'cooling', 'internal', 'storage'].includes(id)) {
    const high = to[1] < from[1] ? to : from,
      low = to[1] < from[1] ? from : to,
      middle = mix(high, low, 0.45)
    return [
      at(high[0], high[1] - 20, 'middle', 0),
      ...beside(middle, 20),
      ...beside(mix(high, low, 0.1), 30),
      at(low[0], low[1] + 15, 'middle', 60),
      ...beside(low, 70),
      ...apart
    ]
  }
  const down = to[1] > from[1],
    flat = Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]) * 0.5,
    ahead = to[0] > from[0],
    // Clear of the head, which stands across the way of the arrow.
    clear = 6 + (half * Math.abs(to[1] - from[1])) / far(from, to)
  return [
    ...(flat ? [at(to[0] + (ahead ? clear : -clear), to[1] - 2, ahead ? 'start' : 'end', 0)] : []),
    ...[1, 0.8, 0.6, 0.4, 0.2, 0].flatMap((t, i) =>
      beside(plus(mix(from, to, t), [0, 1], t === 1 ? 6 : 0), 8 + i * 14)
    ),
    at(to[0], to[1] + (down ? 15 : -20), 'middle', flat ? 10 : 34),
    at(to[0], to[1] + half + 12, ahead ? 'start' : 'end', 24),
    at(to[0], to[1] - half - 16, ahead ? 'start' : 'end', 28),
    ...apart
  ]
}

/** Names that say where the air goes, short everywhere else. */
const wordsOf = (narrow: boolean, open: boolean): Record<Path, string> => ({
  ...pathNames(true, open),
  opaque: L('Sur murs et toit', 'On walls and roof'),
  ...(narrow ? { opaque: L('Sur murs', 'On walls') } : {}),
  ...(narrow ? {} : { air: open ? L('Air et ouvertures', 'Air and openings') : L('Air renouvelé', 'Air renewal') })
})

/** The visitor's own turn of the house, for as long as the page is open. The sun of the south comes from behind it. */
let azimuth = 211,
  drawings = 0

export function openPicture({
  W,
  H,
  narrow,
  full,
  name,
  season,
  onPick,
  canPick,
  onLight,
  onTurn
}: {
  W: number
  H: number
  /** On a phone the words are a little smaller and the margins thin. */
  narrow: boolean
  /** The thickness of all the heat of the fullest season: two pictures with the same one share their scale. */
  full: number
  /** What the picture shows, for who cannot see it. */
  name: string
  season: keyof typeof altitudes
  onPick: (key: Offered) => void
  canPick: (key: Offered | undefined) => boolean
  /** Tells the picture beside this one which part is pointed at, and how the house was turned. */
  onLight?: (part: Path | undefined) => void
  onTurn?: (azimuth: number) => void
}) {
  const svg = s('svg.flow.small.opened', { viewBox: `0 0 ${W} ${H}`, role: 'group', style: { 'max-width': W + 'px' } }),
    under = s('g.under'),
    house = s('g'),
    over = s('g'),
    labels = s('g'),
    note = s('g'),
    id = `open${++drawings}`,
    reach = narrow ? 24 : 44,
    room = narrow ? { side: 40, top: 28, foot: 17 } : { side: 62, top: 50, foot: 26 },
    open = season === 'summer'
  svg.append(under, house, over, note, labels)
  let run: NeedRun,
    plan: Plan | undefined,
    part: Part = [],
    before: Balance | undefined,
    beside: Balance = {},
    current: Balance = {},
    target: Balance = {},
    stop: (() => void) | undefined,
    scale = { least: 0, sum: 1, k: 1 },
    dens: Record<string, number> = {},
    densMax = 1,
    suns: number[] | undefined,
    drawing: ReturnType<typeof drawHouse> | undefined,
    arrows: ReturnType<typeof arrowsOf> = {},
    names: Partial<Record<Path, Name>> = {},
    growing = false,
    lit: Path | undefined

  const pick = (part: Path) => {
    const key = settings[part]
    if (key && canPick(key)) onPick(key)
  }
  function light(part?: Path) {
    if (part === lit) return
    lit = part
    onLight?.(part)
    show()
    function show() {
      svg.classList.toggle('lit', Boolean(part))
      for (const node of svg.querySelectorAll<SVGElement>('[data-part]'))
        node.classList.toggle('on', node.dataset.part === part)
      for (const node of svg.querySelectorAll<SVGElement>('.house3d .el'))
        node.classList.toggle(
          'on',
          partOf(node.dataset.id!) === part || (part === 'sun' && node.dataset.id!.startsWith('window'))
        )
    }
  }

  function mount() {
    const size: [number, number] = [W - 2 * room.side, H - room.top - room.foot]
    let k = 1,
      box: readonly number[] = [0, 0, 1, 1]
    drawing = drawHouse(plan?.shape ?? sketch, {
      ...houseView({
        plan: () => plan,
        run: () => run,
        values: () => dens,
        darkest: () => densMax,
        canPick,
        light,
        pick
      }),
      azimuth,
      size,
      scene(...view) {
        const made = openScene(...view)
        box = made.box
        k = Math.min(size[0] / box[2], size[1] / box[3])
        arrange(made.stage, box, k)
        return made
      },
      onTurn(next) {
        azimuth = next
        onTurn?.(next)
      }
    })
    const [w, tall] = [box[2] * k, box[3] * k],
      frame = { x: (W - w) / 2, y: room.top + (H - room.top - room.foot - tall) / 2, width: w, height: tall }
    for (const [key, value] of Object.entries(frame)) drawing.svg.setAttribute(key, value)
    house.replaceChildren(drawing.svg)
    svg.classList.toggle('sketch', !plan)
    note.replaceChildren(
      ...(plan
        ? []
        : [
            text(
              W - 8,
              narrow ? 14 : H - 9,
              L('Schéma : l’étude n’a pas de plan', 'Sketch: the study has no plan'),
              'note',
              'end'
            )
          ])
    )
  }
  /** Finds the arrows and the places of the names for the house as it stands. */
  function arrange(stage: Stage, box: readonly number[], k: number) {
    const x0 = (W - box[2] * k) / 2,
      y0 = room.top + (H - room.top - room.foot - box[3] * k) / 2,
      put = ([x, y]: Point): Point => [x0 + (x - box[0]) * k, y0 + (y - box[1]) * k]
    arrows = arrowsOf(stage, suns, { put, k, reach, altitude: altitudes[season], W })
    const words = wordsOf(narrow, open),
      // A place for the thickest this flow gets here and in the other season, so that names stay where they are.
      thickOf = (id: Path) =>
        scale.k * Math.max(...[target, beside, before ?? {}].map(values => Math.abs(values[id] ?? 0))),
      shown = all.filter(id => arrows[id]?.length && said(id, target[id] ?? 0)),
      chars = narrow ? [6.7, 6.6] : [7.2, 7.1],
      places = shown.map(id => {
        const own = [words[id].length * chars[0], valueOf(id, target).length * chars[1]]
        return placesOf(id, arrows[id]!, thickOf(id), Math.max(...own) + 2)
      }),
      taken = shown.flatMap(id => arrows[id]!.flatMap(item => boxesOf(item, thickOf(id) * item.share))),
      hull = stage.hull.map(put),
      weigh = (box: Box) => coveredBy(hull, box) * 55,
      marks: Box[] = [
        // The compass stands in the lower left corner of the house, the name of the season over it on a phone.
        ...(narrow || !plan ? [] : [[x0 + 8, y0 + box[3] * k - 40, x0 + 62, y0 + box[3] * k + 2] as Box]),
        ...(narrow ? [[0, 0, 152, 20] as Box] : []),
        ...(plan ? [] : [(narrow ? [W - 180, 0, W, 18] : [W - 200, H - 22, W, H]) as Box])
      ],
      ranks = seat(places, [...taken, ...marks, ...marks, ...marks], weigh, [5, 1, W - 5, H - 1])
    names = Object.fromEntries(shown.map((id, i) => [id, places[i][ranks[i]].name]))
    paint(current)
  }
  /** Whether a flow is worth its name: a season always says its own need, be it zero. */
  const said = (id: Path, value: number) =>
    Math.abs(value) > scale.least || id === (season === 'winter' ? 'heating' : 'cooling')
  const changeOf = (id: Path, values: Balance) => {
    if (!before || growing) return ''
    const change = Math.abs(values[id] ?? 0) - Math.abs(before[id] ?? 0)
    return Math.abs(change) >= 1 ? signed(change, 0) : ''
  }
  const valueOf = (id: Path, values: Balance) =>
    kwhOf(values[id] ?? 0, narrow) + (changeOf(id, values) && ' ' + changeOf(id, values))
  /** Heat that goes the other way than its name lets one expect. */
  const turned = (id: Path, value: number) => (leaving(id) && id !== 'storage' ? value > 0 : value < 0)

  function stream(id: Path, value: number) {
    const act = settings[id] && canPick(settings[id]),
      fill = palette[tones[id] ?? 'arrow-cold'],
      backwards = leaving(id) ? value > 0 : value < 0,
      node = s('g.stream' + (id === 'heating' || id === 'cooling' ? '.strong' : '') + (act ? '.act' : ''), {
        'data-part': id
      })
    for (const { from, to, share, behind } of arrows[id]!) {
      const thick = Math.abs(value) * scale.k * share
      if (!(thick > 0)) continue
      const way = backwards ? { from: to, to: from } : { from, to },
        d = arrow({ ...way, blunt: id === 'sun' }, thick)
      if (!behind) {
        node.append(s('path', { d, fill }))
        continue
      }
      // Behind the wall, again through its glass, and then across the room.
      const pane = 'M' + behind.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L') + 'Z',
        clip = `${id}-${under.childElementCount}`,
        glass: Point = mix(mix(behind[0], behind[2], 0.5), mix(behind[1], behind[3], 0.5), 0.5),
        outside = arrow({ from, to: glass, blunt: true }, thick)
      under.append(s('path.beam', { d: outside, fill, 'data-part': id }))
      node.append(
        s('clipPath', { id: ids(clip) }, s('path', { d: pane })),
        s('path', { d: outside, fill, 'clip-path': `url(#${ids(clip)})` }),
        s('path.inRoom', { d: arrow({ from: glass, to, blunt: true }, thick), fill })
      )
    }
    node.addEventListener('pointerenter', () => light(id))
    node.addEventListener('pointermove', event =>
      tooltip(
        event,
        flowTip(
          pathNames(false, open)[id] +
            (turned(id, value) ? (leaving(id) ? L(' (entre)', ' (coming in)') : L(' (sort)', ' (going out)')) : ''),
          Math.abs(value),
          scale.sum
        )
      )
    )
    node.addEventListener('pointerleave', event => {
      light()
      tooltip(event)
    })
    if (act) node.addEventListener('click', () => pick(id))
    return node
  }
  const ids = (name: string) => `${id}-${name}`

  function paint(values: Balance) {
    const words = wordsOf(narrow, open),
      full = pathNames(false, open)
    under.replaceChildren()
    over.replaceChildren()
    labels.replaceChildren()
    for (const id of all) {
      const value = values[id] ?? 0,
        name = names[id]
      if (arrows[id]?.length && Math.abs(value) > 0 && said(id, target[id] ?? 0)) over.append(stream(id, value))
      if (!name) continue
      const { x, y, anchor } = name,
        strong = (id === 'heating' || id === 'cooling') && Math.abs(value) >= 0.5,
        change = changeOf(id, values),
        node = s(
          'g.name' + (strong ? '.strong' : ''),
          { 'data-part': id },
          text(x, y, words[id] + (turned(id, value) && !narrow ? L(' (entre)', ' (in)') : ''), 'word', anchor),
          s(
            'text.val',
            { x, y: y + 14, 'text-anchor': anchor },
            kwhOf(value, narrow),
            change ? s('tspan.change', { dx: 4 }, change) : ''
          )
        )
      if (settings[id] && canPick(settings[id])) {
        node.classList.add('act')
        node.addEventListener('click', () => pick(id))
      }
      node.addEventListener('pointerenter', () => light(id))
      node.addEventListener('pointerleave', () => light())
      labels.append(node)
    }
    const say = (sign: number) =>
      all
        .filter(id => sign * (values[id] ?? 0) > scale.least)
        .map(id => full[id] + ' ' + n(Math.abs(values[id]!), 0) + ' kWh')
        .join(', ')
    svg.setAttribute(
      'aria-label',
      name +
        (plan ? '' : L('. Schéma, sans plan', '. Sketch, no plan')) +
        L('. Bilan de chaleur. Entre : ', '. Heat balance. Comes in: ') +
        say(1) +
        L('. Sort : ', '. Goes out: ') +
        say(-1) +
        '.'
    )
  }

  return {
    svg,
    light,
    /** Turns the house as the one beside it was turned. */
    face: (next: number) => drawing?.face(next),
    /** Every house has a drawing here, be it a sketch. */
    hasPlan: () => true,
    /** Shows a house over a season. `reference` is the starting house, `others` share its scale, `partner` is the other season. */
    show(
      next: NeedRun,
      nextPart: Part,
      reference: NeedRun | undefined,
      others: NeedRun[] = [],
      partner: Part = nextPart
    ) {
      const known = Boolean(run),
        old = JSON.stringify(plan?.shape),
        houses = [next, ...others]
      run = next
      part = nextPart
      plan = planOf(next)
      suns = windowSun(next, part)
      growing = false
      target = balance(next, part)
      before = reference ? balance(reference, part) : undefined
      beside = balance(next, partner)
      scale = {
        least: 0.004 * Math.max(...houses.map(item => incoming(balance(item, part)))),
        sum: Math.max(1e-6, incoming(target)),
        k: full / fullest(houses, seasonsOf())
      }
      dens = density(plan, part)
      densMax = darkest(houses, seasonsOf())
      stop?.()
      const start = known ? current : target
      current = start
      if (!known || old !== JSON.stringify(plan?.shape)) mount()
      else drawing!.face(azimuth)
      stop = animate(700, t => {
        current = blend(start, target, ease(t))
        paint(current)
      })
    },
    /** The year adding up: finished months plus the elapsed share of the running one, among those of the picture. */
    grow(month: number, share: number) {
      stop?.()
      growing = true
      const months = isRange(part) ? [] : part,
        done = balance(
          run,
          months.filter(item => item < month)
        ),
        running = balance(run, months.includes(month) ? [month] : [])
      current = Object.fromEntries(Object.keys(target).map(id => [id, (done[id] ?? 0) + (running[id] ?? 0) * share]))
      paint(current)
    },
    /** What the colours of the house mean: the darkest value, absent when no part can be coloured. */
    top: () => (plan && Object.keys(plan.parts).length ? densMax : undefined)
  }
}

/** The share of a box, from 0 to 1, that lies on the house. */
function coveredBy(hull: Point[], [x0, y0, x1, y1]: Box) {
  let inside = 0
  for (const x of [x0, (x0 + x1) / 2, x1])
    for (const y of [y0, (y0 + y1) / 2, y1])
      if (
        hull.every((a, i) => {
          const b = hull[(i + 1) % hull.length]
          return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0
        })
      )
        inside++
  return inside / 9
}
