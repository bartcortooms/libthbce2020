// From the meter to the rooms and the taps: what is bought, what the air or the ground adds, what is lost on the way.
import { h, s, tooltip } from './dom.ts'
import { L, n } from './i18n.ts'
import { palette } from './color.ts'
import { waterHeatersOf } from './curves.ts'
import { machinesIn } from './building-energy.ts'
import { annual, carriers, useNames, maker } from './energy.ts'
import { flatsOf } from './home-words.ts'
import { besidesOf } from './plant-year.ts'
import { formerSize } from './flow.ts'
import { hasLift } from './home-words.ts'
import { spread, text } from './tools.ts'
import { ofWidth, phone, roomFor, within } from './screen.ts'
import type { Flows } from './energy.ts'
import type { Colour } from './color.ts'
import type { Carrier, EnergyRun, Use } from './types.ts'

/** Where the left column comes from: what is bought, the panels, the outside air, the ground and the collectors of a solar water heater. */
type Source = 'fumes' | 'computers' | Carrier | 'air' | 'houseAir' | 'ground' | 'sunHeat'
/** A band on its way to the machine that makes heat, straight to a use, or away to what Cep does not count. */
type Part = [goal: 'machine' | 'away' | Use, value: number, colour: Colour, name: string, was?: number | undefined]
interface Origin {
  id: Source
  /** All that comes from it, with `more`: what a common plant takes for other buildings. */
  value: number
  more: number
  parts: Part[]
  /** Its place across the picture. */
  c: number
}
type Outcome =
  'others' | 'rooms' | 'pipes' | 'buffer' | 'taps' | 'tank' | 'spent' | 'cooling' | 'light' | 'fans' | 'away'
interface EnergyView {
  W: number
  run: EnergyRun
  flows: Flows
  /** What the full thickness stands for, in Wh, when the picture shares its scale. */
  full?: number
  before?: Flows | undefined
  narrow: boolean
}

const inks: Record<Use, Colour> = {
  heating: 'use-heating',
  water: 'use-water',
  cooling: 'use-cooling',
  light: 'use-light',
  fans: 'use-fans'
}
const direct = ['cooling', 'light', 'fans'] as const
/** What is for another building has this fill and an outline, and none of the colours of a use. */
const plain: Colour = 'raised'
/** Short names on a phone. Beside heat from a network, “grid” (“réseau”) could mean either, so electricity has its own name. */
const sourceNames = (narrow: boolean, onNetwork: boolean, airAndFumes: boolean) => ({
  air: airAndFumes
    ? narrow
      ? L('Air, fumées', 'Air, flue gas')
      : L('Pris à l’air et aux fumées', 'From the air and flue gas')
    : narrow
      ? L('Pris à l’air', 'From the air')
      : L('Pris à l’air', 'Taken from the air'),
  fumes: narrow ? L('Fumées', 'Flue gas') : L('Chaleur des fumées', 'Heat from the flue gas'),
  computers: narrow ? L('Ordinateurs', 'Computers') : L('Chaleur des ordinateurs', 'Heat of computers'),
  houseAir: narrow ? L('Air extrait', 'House air') : L('Pris à l’air extrait', 'From extracted air'),
  ground: narrow ? L('Pris au sol', 'Ground') : L('Pris au sol', 'Taken from the ground'),
  sunHeat: narrow ? L('Soleil', 'Sun') : L('Chaleur du soleil', 'Heat from the sun'),
  grid: !narrow
    ? L('Électricité achetée', 'Electricity bought')
    : onNetwork
      ? L('Électricité', 'Electricity')
      : L('Réseau', 'Grid'),
  sun: narrow ? L('Panneaux', 'Panels') : L('Panneaux solaires', 'Solar panels'),
  gas: narrow ? L('Gaz', 'Gas') : L('Gaz acheté', 'Gas bought'),
  wood: narrow ? L('Bois', 'Wood') : L('Bois acheté', 'Wood bought'),
  network: narrow ? L('Chaleur', 'Heat') : L('Réseau de chaleur', 'Heat network')
})

const total = (item: Origin, goal: Part[0]) =>
  item.parts.reduce((acc, part) => acc + (part[0] === goal ? part[1] : 0), 0)

/** Heat from the outside air, or from the air that leaves the house. */
const airOf = (x: Flows, id: 'air' | 'houseAir') => (id === 'air' ? x.air - x.houseAir : x.houseAir)
/** What the panels make beyond the uses of Cep. */
const surplus = (x: Flows) => (x.pv ? Math.max(0, x.pv.produced - x.sources.sun) : 0)
/** All that comes in, in Wh: the thickness of the picture. */
export const sizeOf = (x: Flows): number =>
  carriers.reduce((acc, carrier) => acc + x.sources[carrier], 0) +
  x.air +
  x.ground +
  x.fumes +
  x.computers +
  x.sunHeat +
  surplus(x) +
  (x.others ? sizeOf(x.others) : 0)
/** The words for the other buildings on a common plant, and for the one whose Cep this is. */
function plantNames(house: unknown, narrow: boolean) {
  const { count, homes } = besidesOf(house) ?? { count: 1, homes: 0 },
    one = count === 1,
    size = (flats: number | undefined) =>
      flats ? L(`, ${flats} logement${flats > 1 ? 's' : ''}`, `, ${flats} flat${flats > 1 ? 's' : ''}`) : ''
  return {
    others: one
      ? L('L’autre bâtiment', 'The other building') + size(homes)
      : L(`Les ${count} autres bâtiments`, `The ${count} other buildings`) + size(homes),
    short: one ? L('L’autre', 'Other') : L('Les autres', 'Others'),
    plus: (amount: string) =>
      `+ ${amount} ` +
      (one
        ? narrow
          ? L('l’autre', 'other')
          : L('pour l’autre', 'for the other')
        : narrow
          ? L('les autres', 'others')
          : L('pour les autres', 'for the others')),
    this: L('Ce bâtiment', 'This building') + size(flatsOf(house))
  }
}
/** What leaves the machine and reaches nobody. A plant of many homes has tanks and pipes that the page does not count. */
function lostNames(run: EnergyRun): Record<'tank' | 'spent', [name: string, short: string]> {
  const machines = machinesIn(run)
  if (machines)
    return {
      tank: [
        machines.stored
          ? L('Perdu par le stockage et les tuyaux', 'Lost by storage and pipes')
          : L('Perdu par les tuyaux', 'Lost by the pipes'),
        L('Pertes', 'Losses')
      ],
      spent: [L('Perdu à la production', 'Lost where heat is made'), L('Product.', 'Plant')]
    }
  return {
    tank: [
      waterHeatersOf(run)
        ? L('Perdu par les ballons et les tuyaux', 'Lost by the tanks and pipes')
        : L('Perdu par le ballon et les tuyaux', 'Lost by the tank and pipes'),
      L('Pertes', 'Losses')
    ],
    spent: [L('Perdu par l’appareil', 'Lost by the appliance'), L('Appareil', 'Unit')]
  }
}
/** What stays free on each side of the name of the machine. The narrowest phones draw the picture a little smaller. */
const margin = (narrow: boolean) => (narrow ? 14 : 12)
let pen: CanvasRenderingContext2D | undefined
/** How wide a name of the picture is, before it is on the page. */
function widthOf(name: string, size: number) {
  pen ??= document.createElement('canvas').getContext('2d')!
  pen.font = `${size}px ${getComputedStyle(document.documentElement).getPropertyValue('--ui')}`
  return pen.measureText(name).width
}
/** The name of the machine, on two lines of about the same length where one is too long for its box. */
function linesOf(name: string, room: number) {
  if (widthOf(name, 14) <= room) return [name]
  // A small word goes with the one after it.
  const words = name.split(/(?<! (?:et|à|and)) /),
    ways = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]),
    longest = (lines: string[]) => Math.max(...lines.map(line => widthOf(line, 14)))
  return ways.reduce((best, way) => (longest(way) < longest(best) ? way : best), ways[0] ?? [name])
}
/** The share of the height of the picture that all bands together have in a year. */
const thickest = 0.64
/** The least height that has room for what a common plant makes for others, and for each name of this building under it.
    It is that of the year in every period, so that the picture keeps its place. */
function heightFor(run: EnergyRun) {
  const year = annual(run),
    others = year.others ? sizeOf(year.others) : 0,
    { light, fans, cooling } = year.used,
    own = [
      year.given - year.buffer,
      year.buffer,
      year.water - year.tank,
      year.tank,
      year.spent,
      light,
      fans,
      cooling,
      surplus(year)
    ].filter(value => value >= 500)
  let H = 326
  const high = () => {
    const wide = (value: number) => (value * H * thickest) / sizeOf(year) + 7
    // The pipes of the heating have a name of one line, and this building has its own over all of its names.
    return own.reduce((acc, value) => acc + Math.max(35, wide(value)), 20 + 34 + Math.max(35, wide(others)))
  }
  while (H < 640 && high() > H - 6) H += 6
  return H
}
/** A line with the name of the building whose Cep this is, over what reaches it or under it on a phone. */
function ownPart(
  outs: readonly { id: Outcome; at: number; room: number }[],
  { narrow, W, b, name }: { narrow: boolean; W: number; b: number; name: string }
) {
  const own = outs.filter(({ id }) => id !== 'others'),
    [first, last] = [own[0], own.at(-1)]
  if (!first || !last) return []
  if (!narrow) {
    const y = first.at - first.room / 2 - 5
    return [s('path.edge', { d: `M${b} ${y}H${W}` }), text(b + 14, y - 7, name, 'word ofThis')]
  }
  const [left, right, y] = [
    Math.max(2, first.at - first.room / 2 + 3),
    Math.min(W - 2, last.at + last.room / 2 - 3),
    b + 74
  ]
  return [
    s('path.edge', { d: `M${left} ${y - 4}V${y}H${right}V${y - 4}` }),
    text((left + right) / 2, y + 16, name, 'val', 'middle')
  ]
}
/** About the width of a word of a phone, with the space that keeps it clear of the next. */
const wordRoom = (word: string) => word.length * 6.2 + 5
/** Bands that would run past the edge give up the space around them, never their own width. */
function fitBands(items: { room: number; w: number }[], across: number) {
  const least = items.reduce((acc, item) => acc + item.w + 4, 0),
    wanted = items.reduce((acc, item) => acc + item.room, 0)
  if (wanted <= across) return
  const share = Math.max(0, (across - least) / (wanted - least))
  for (const item of items) item.room = item.w + 4 + (item.room - item.w - 4) * share
}
interface Label {
  at: number
  room: number
}
/** The names of a phone in one row, or by turns in two where one is too short for them. */
function inRows<T extends Label>(items: T[], across: number): T[][] {
  const rows =
    items.reduce((acc, item) => acc + item.room, 0) <= across - 4
      ? [items]
      : [items.filter((_, i) => i % 2 === 0), items.filter((_, i) => i % 2)]
  for (const row of rows) spread(row, 2, across - 2)
  return rows
}
/** What a second row of names takes from the length of the bands: the picture keeps its height. */
const secondRow = 30
/**
 * `flows` comes from annual(), flowsOf() or hourly(). `before` is compared with it.
 * The left column adds up to the right one: what is lost has its own band.
 */
export function energyPicture({ W, run, flows: f, full, before, narrow }: EnergyView) {
  const { others } = f,
    besides = others && plantNames(run.house, narrow),
    lost = lostNames(run),
    // The names over a phone's picture have one line more, and the building stands under a line of its own.
    [over, under] = others && narrow ? [15, 70] : [0, 0],
    tight = !narrow && W < 960,
    // In a narrow column of a computer the year stands under it on the first screen: its bands are a little shorter.
    short = narrow && !phone(),
    lowest = others ? heightFor(run) : 326,
    H = Math.round(narrow ? (short ? 328 : 352) + over + under : roomFor(lowest, within(lowest, ofWidth(W, 0.5), 760))),
    unit = f.hourly ? 'Wh' : 'kWh',
    u = f.hourly ? 1 : 1000,
    show = (value: number) => n(value / u, 0) + ' ' + unit
  const across = narrow ? W : H,
    k = (narrow ? Math.min(240, W * 0.48) : H * thickest) / Math.max(f.hourly ? 200 : 1, full ?? sizeOf(f)),
    svg = s('svg.flow.energy', { viewBox: `0 0 ${W} ${H}`, role: 'img', style: { 'max-width': W + 'px' } })
  const pt = (a: number, c: number) => (narrow ? c.toFixed(1) + ' ' + a.toFixed(1) : a.toFixed(1) + ' ' + c.toFixed(1))
  // Between its two columns of words, the machine stands a little before the middle.
  const start = tight ? 166 : 214,
    end = W - (tight ? 224 : 238),
    centre = start + (end - start) * 0.53,
    half = within(88, (end - start) * 0.147, 120)
  const down = short ? { a: 52, m0: 146, m1: 190, b: 284 } : { a: 52, m0: 158, m1: 202, b: 308 },
    upright = { a: down.a + over, m0: down.m0 + over, m1: down.m1 + over, b: down.b + over },
    A = narrow ? { ...upright } : { a: start, m0: centre - half, m1: centre + half, b: end },
    t = 9
  const shape = (a0: number, c0: number, a1: number, c1: number, w: number) => {
    const m = (a0 + a1) / 2
    return `M${pt(a0, c0)}C${pt(m, c0)} ${pt(m, c1)} ${pt(a1, c1)}L${pt(a1, c1 + w)}C${pt(m, c1 + w)} ${pt(m, c0 + w)} ${pt(a0, c0 + w)}Z`
  }
  /** The two sides of a band, without its ends. */
  const edges = (a0: number, c0: number, a1: number, c1: number, w: number) => {
    const m = (a0 + a1) / 2
    return [0, w].map(by => `M${pt(a0, c0 + by)}C${pt(m, c0 + by)} ${pt(m, c1 + by)} ${pt(a1, c1 + by)}`).join('')
  }
  /** How wide the bands were in the starting house, where that is clearly another width. They lie over all of them. */
  const formers: SVGElement[] = []
  const stream = (
    a0: number,
    c0: number,
    a1: number,
    c1: number,
    w: number,
    colour: Colour,
    name: string,
    value: number,
    was?: number
  ) => {
    // One hour moves with the hours before it: its numbers say the change.
    const former = formerSize(w, was === undefined || f.hourly ? undefined : was * k)
    if (former) {
      const by = (w - former) / 2,
        inside = (c: number) => within(1, c + by, across - 1 - former)
      formers.push(s('path.former', { d: shape(a0, inside(c0), a1, inside(c1), former) }))
    }
    if (w < 0.2) return
    const node = s('path.thread' + (colour === plain ? '.ofOthers' : ''), {
      'data-part': colour === plain ? undefined : colour,
      fill: palette[colour],
      d: shape(a0, c0, a1, c1, w)
    })
    node.addEventListener('pointermove', event => tooltip(event, h('div', h('b', name), h('div', show(value)))))
    node.addEventListener('pointerleave', event => tooltip(event))
    svg.append(node)
    if (colour === plain) svg.append(s('path.edge', { d: edges(a0, c0, a1, c1, w) }))
  }
  const block = (a: number, c: number, w: number, colour: Colour) =>
    w > 0 &&
    svg.append(
      s('rect', {
        ...(narrow
          ? { x: c, y: a, width: Math.max(1, w), height: t }
          : { x: a, y: c, width: t, height: Math.max(1, w) }),
        fill: palette[colour],
        rx: 2
      })
    )

  // Left: each source with what it feeds. The order keeps the bands to the machine above those that go straight to a use.
  const names = sourceNames(narrow, f.sources.network > 0, f.airAndFumes),
    fed = useNames(run.house),
    sources: Origin[] = [],
    air = others?.air ?? 0,
    ground = others?.ground ?? 0,
    /** What other buildings take comes first, so that it lies beside the colours and not between them. */
    first = (value: number): Part[] =>
      value > 0 ? [['machine', value, plain, besides!.others.replace(/,.*/, '')]] : []
  const airs = [
    [
      'air',
      f.airAndFumes
        ? L('Chaleur prise à l’air et aux fumées', 'Heat taken from the air and the flue gas')
        : L('Chaleur prise à l’air', 'Heat taken from the air')
    ],
    [
      'houseAir',
      L(
        'Chaleur prise à l’air que la ventilation sort de la maison',
        'Heat taken from the air that the ventilation takes out of the house'
      )
    ]
  ] as const
  for (const [id, name] of airs) {
    const own = airOf(f, id),
      more = id === 'air' ? air : 0
    if (own + more >= u / 2)
      sources.push({
        id,
        value: own + more,
        more,
        c: 0,
        parts: [...first(more), ['machine', own, 'from-air-pale', name, before && airOf(before, id)]]
      })
  }
  if (f.ground + ground >= u / 2)
    sources.push({
      id: 'ground',
      value: f.ground + ground,
      more: ground,
      c: 0,
      parts: [
        ...first(ground),
        [
          'machine',
          f.ground,
          'from-ground-pale',
          L('Chaleur prise au sol', 'Heat taken from the ground'),
          before?.ground
        ]
      ]
    })
  const uncounted = [
    [
      'fumes',
      'from-gas',
      L(
        'Chaleur de la vapeur des fumées, que l’énergie achetée ne compte pas',
        'Heat of the vapour in the flue gas, which the energy bought does not count'
      )
    ],
    [
      'computers',
      'from-grid',
      L(
        'Chaleur d’ordinateurs, dont l’électricité n’est pas comptée',
        'Heat of computers, whose electricity is not counted'
      )
    ]
  ] as const
  for (const [id, , name] of uncounted) {
    const more = others?.[id] ?? 0
    if (f[id] + more >= u / 2)
      sources.push({
        id,
        value: f[id] + more,
        more,
        c: 0,
        parts: [...first(more), ['machine', f[id], 'use-heating', name, before?.[id]]]
      })
  }
  if (f.sunHeat >= u / 2)
    sources.push({
      id: 'sunHeat',
      value: f.sunHeat,
      more: 0,
      c: 0,
      parts: [
        [
          'machine',
          f.sunHeat,
          'flow-sun',
          L(
            'Chaleur du soleil, par les capteurs du chauffe-eau',
            'Heat from the sun, through the collectors of the water heater'
          ),
          before?.sunHeat
        ]
      ]
    })
  for (const carrier of ['gas', 'wood', 'network', 'sun', 'grid'] as const) {
    const from = f.from[carrier],
      extra = carrier === 'sun' ? surplus(f) : 0,
      more = others?.sources[carrier] ?? 0,
      value = f.sources[carrier] + extra + more
    if (value * k < 0.2 && carrier !== 'grid') continue
    sources.push({
      id: carrier,
      value,
      more,
      parts: [
        ...first(more),
        ...(['heating', 'water'] as const).map((use): Part => [
          'machine',
          from[use],
          inks[use],
          names[carrier] + ' · ' + fed[use].toLowerCase(),
          before?.from[carrier][use]
        ]),
        ...direct.map((use): Part => [
          use,
          from[use],
          inks[use],
          names[carrier] + ' · ' + fed[use].toLowerCase(),
          before?.from[carrier][use]
        ]),
        [
          'away',
          extra,
          'flow-sun',
          L('Électricité des panneaux non comptée dans le Cep', 'Electricity of the panels not counted in Cep')
        ]
      ].filter(part => (part as Part)[1] > 0)
    } as Origin)
  }
  const gap = narrow ? 12 : sources.length > 3 ? 14 : 26,
    wLeft = sources.reduce((acc, item) => acc + item.value * k, 0) + gap * (sources.length - 1)
  // A machine that hardly runs is much larger than what enters it. It then stands beside the bands that pass it by.
  const inside = k * sources.reduce((acc, item) => acc + total(item, 'machine'), 0),
    called = maker(run),
    // The box of a phone grows with the name. The one of a computer keeps its width, and the name takes two lines.
    title = narrow ? [called] : linesOf(called, 2 * half - 2 * margin(narrow)),
    least = narrow
      ? Math.max(machinesIn(run) ? 168 : 142, widthOf(called, 12) + 2 * margin(narrow))
      : title.length > 1
        ? 86
        : 66,
    thick = Math.max(least, inside + 16),
    passing = k * sources.reduce((acc, item) => acc + item.value, 0) - inside,
    beside = inside < thick / 3 && passing > 30 && thick + wLeft + 14 < across
  let c = beside
    ? Math.max(thick - inside + 10, (across - wLeft) / 2)
    : Math.max(narrow ? 14 : 20, (across - wLeft) / 2 - (narrow ? 0 : 20))
  for (const item of sources) {
    item.c = c
    c += item.value * k + gap
  }

  // Right: useful heat and what is lost, then light, fans and active cooling.
  // Within one hour the tank and the pipes may keep heat for later, so an hour only shows where the heat is sent.
  const rooms = f.given - f.pipes - f.buffer,
    taps = f.water - f.tank
  const outs = (
    [
      // What a common plant loses for other buildings is in it.
      ['others', besides?.others, besides?.short, others ? sizeOf(others) : 0, plain],
      [
        'rooms',
        f.hourly ? L('Envoyé au chauffage', 'Sent to the heating') : L('Chaleur dans les pièces', 'Heat in the rooms'),
        L('Pièces', 'Rooms'),
        rooms,
        'made-heating'
      ],
      ['pipes', L('perdus en route', 'lost on the way'), '', f.pipes, 'made-pipes'],
      [
        'buffer',
        L('Perdu par le ballon tampon', 'Lost by the buffer tank'),
        L('Tampon', 'Buffer'),
        f.buffer,
        'made-lost'
      ],
      [
        'taps',
        f.hourly
          ? L('Envoyé à l’eau chaude', 'Sent to the hot water')
          : L('Eau chaude aux robinets', 'Hot water at the taps'),
        f.hourly ? L('Eau', 'Water') : L('Robinets', 'Taps'),
        taps,
        'made-water'
      ],
      ['tank', ...lost.tank, f.tank, 'made-lost'],
      // Beside electric heaters and the element, only the pump of the collectors uses electricity that is no heat.
      f.sunHeat
        ? ['spent', L('Pompe des capteurs', 'Pump of the collectors'), L('Pompe', 'Pump'), f.spent, 'void']
        : ['spent', ...lost.spent, f.spent, 'void'],
      ...direct.map(use => [
        use,
        use === 'cooling' ? L('Climatisation', 'Air conditioning') : fed[use],
        {
          cooling: L('Clim', 'AC'),
          light: L('Lumière', 'Light'),
          fans: hasLift(run.house) ? L('Vent., asc.', 'Fans, lift') : L('Ventil.', 'Fans')
        }[use],
        f.used[use],
        inks[use]
      ]),
      [
        'away',
        L('Autres appareils et réseau', 'Other appliances and grid'),
        L('Ailleurs', 'Away'),
        surplus(f),
        'flow-sun'
      ]
    ] as [id: Outcome, name: string, short: string, value: number, colour: Colour][]
  )
    .filter(([, , , value]) => value * k > (narrow ? 1 : 0.35))
    .map(([id, name, short, value, colour]) => ({
      id,
      name,
      short,
      value,
      colour,
      w: value * k,
      room: narrow
        ? Math.max(short.length * 6.3 + 8, value * k + 6)
        : // Under the other buildings stands the name of this one.
          Math.max(id === 'pipes' ? 20 : 35, value * k + 7) + (id === 'others' ? 34 : 0),
      at: 0
    }))
  fitBands(outs, across - 4)
  const high = outs.reduce((acc, item) => acc + item.room, 0)
  let place = Math.max(4, beside ? across - high - 4 : (across - high) / 2)
  for (const item of outs) {
    item.at = place + item.room / 2
    place += item.room
  }
  spread(outs, 2, across - 2)
  if (!narrow && outs[0]?.id === 'others') outs[0].at = Math.max(outs[0].at - 17, outs[0].w / 2 + 3)

  const changed = (value: number, was: number | undefined) =>
    before && was !== undefined && Math.abs(value - was) / u >= 0.5
      ? (value > was ? '+' : '−') + n(Math.abs(value - was) / u, 0)
      : ''
  const wasOf = (id: Source) =>
    id === 'air' || id === 'houseAir'
      ? before && airOf(before, id)
      : id === 'ground' || id === 'sunHeat' || id === 'fumes' || id === 'computers'
        ? before?.[id]
        : id === 'sun'
          ? before && before.sources.sun + surplus(before)
          : before?.sources[id]
  const tags = sources.map(item => ({
    item,
    at: item.c + (item.value * k) / 2,
    change: changed(item.value - item.more, wasOf(item.id)),
    more: item.more * k >= 0.2 ? besides?.plus(n(item.more / u, 0)) : undefined,
    room: item.more ? 52 : 36
  }))
  // On a phone the names stand over and under the picture. They keep to its width by themselves, whatever the bands do.
  if (narrow) {
    for (const tag of tags)
      tag.room = Math.max(
        wordRoom(names[tag.item.id]),
        wordRoom(show(tag.item.value - tag.item.more) + tag.change) + 4,
        wordRoom(tag.more ?? '')
      )
    const usual = tags.map(tag => Math.max(92, tag.room))
    if (usual.reduce((a, b) => a + b, 0) <= across - 4) tags.forEach((tag, i) => (tag.room = usual[i]))
  }
  const above = narrow ? inRows(tags, across) : [tags],
    below = narrow
      ? inRows(
          outs
            .filter(item => item.id !== 'pipes')
            .map(item => ({ item, at: item.at, room: Math.max(wordRoom(item.short), wordRoom(n(item.value / u, 0))) })),
          across
        )
      : []
  // A name over the picture of a common plant has one line more, and the place for two rows under it is there already.
  const rowAbove = secondRow + (others ? 14 : 0)
  if (above.length > 1) A.a += rowAbove
  if (below.length > 1 && !others) A.b -= secondRow

  // The machine sits on the flows it joins, level with what feeds it.
  const into = sources
      .flatMap(item => item.parts.filter(part => part[0] === 'machine').map(part => part[1]))
      .reduce((a, b) => a + b, 0),
    off = into * k < 0.6
  const feeding = sources.find(item => item.parts.some(part => part[0] === 'machine'))
  // In an hour when the machine rests, nothing feeds it.
  const machineAt =
    beside && feeding
      ? Math.max(1, feeding.c + inside - thick - 6)
      : Math.max(1, Math.min(across - thick - 1, (feeding?.c ?? 40) - 8 - (thick - inside - 16) / 2 + (narrow ? 0 : 6)))
  // Its flows join it at its middle, or at its foot when it stands beside the others.
  const mouth = beside ? thick - inside - 4 : (thick - inside) / 2
  let enter = machineAt + mouth
  const leave = Object.fromEntries(outs.map(item => [item.id, item.at - item.w / 2])) as Record<Part[0], number>
  for (const item of sources) {
    let from = item.c
    for (const [goal, value, colour, name, was] of item.parts) {
      const w = value * k
      if (goal === 'machine') {
        stream(A.a + t, from, A.m0, enter, w, colour, name, value, was)
        enter += w
      } else if (leave[goal] !== undefined) {
        stream(A.a + t, from, A.b, leave[goal], w, colour, name, value, was)
        leave[goal] += w
      }
      from += w
    }
    block(A.a, item.c, item.more * k, 'track-fill')
    block(
      A.a,
      item.c + item.more * k,
      (item.value - item.more) * k,
      (
        {
          air: 'from-air',
          houseAir: 'from-air',
          ground: 'from-ground',
          fumes: 'from-gas',
          computers: 'from-grid',
          sunHeat: 'from-sun',
          grid: 'from-grid',
          sun: 'from-sun',
          gas: 'from-gas',
          wood: 'from-wood',
          network: 'from-network'
        } as const
      )[item.id]
    )
  }
  const wasOut = before && {
    rooms: before.given - before.pipes - before.buffer,
    pipes: before.pipes,
    buffer: before.buffer,
    taps: before.water - before.tank,
    tank: before.tank,
    spent: before.spent,
    cooling: before.used.cooling,
    light: before.used.light,
    fans: before.used.fans,
    away: surplus(before)
  }
  let exit = machineAt + mouth
  for (const item of outs)
    if (!(direct as readonly string[]).includes(item.id) && item.id !== 'away') {
      const was = item.id === 'others' ? undefined : wasOut?.[item.id]
      stream(A.m1, exit, A.b, item.at - item.w / 2, item.w, item.colour, item.name, item.value, was)
      exit += item.w
    }
  svg.append(
    ...formers,
    s(
      'rect.machine',
      narrow
        ? { x: machineAt, y: A.m0, width: thick, height: A.m1 - A.m0, rx: 6 }
        : { x: A.m0, y: machineAt, width: A.m1 - A.m0, height: thick, rx: 6 }
    )
  )
  const mx = narrow ? machineAt + thick / 2 : (A.m0 + A.m1) / 2,
    lower = 8 * (title.length - 1),
    my = (narrow ? (A.m0 + A.m1) / 2 : machineAt + thick / 2) + lower
  // One machine for several buildings has one ratio, that of all it makes.
  const all = [f, ...(others ? [others] : [])],
    made = all.reduce((acc, { given, water }) => acc + given + water, 0),
    eaten = all.reduce((acc, { used }) => acc + used.heating + used.water, 0),
    ratio = !off && eaten > 0 && made > 0 ? n(made / eaten, made / eaten < 1.05 ? 2 : 1) : undefined
  const nameAt = my + (ratio ? (narrow ? -4 : -10) : 5) - 2 * lower
  svg.append(...title.map((line, i) => text(mx, nameAt + 16 * i, line, 'word machineName', 'middle')))
  if (off) svg.append(text(mx, my + 19, L('à l’arrêt', 'off'), 'val', 'middle'))
  else if (ratio)
    svg.append(
      ...(narrow
        ? [text(mx, my + 13, L(`1 kWh → ${ratio} de chaleur`, `1 kWh → ${ratio} of heat`), 'val', 'middle')]
        : [
            text(mx, my + 9, L('1 kWh consommé donne', '1 kWh used gives'), 'val', 'middle'),
            text(mx, my + 25, L(`${ratio} kWh de chaleur`, `${ratio} kWh of heat`), 'val', 'middle')
          ])
    )

  // Names on both sides, kept apart.
  const word = (
    x: number,
    y: number,
    name: string,
    value: string,
    change: string,
    anchor: 'start' | 'middle' | 'end',
    faint?: boolean,
    more?: string
  ) =>
    svg.append(
      s(
        'g.name' + (faint ? '.faint' : ''),
        text(x, y, name, 'word', anchor),
        s(
          'text.val',
          { x, y: y + (narrow ? 15 : 16), 'text-anchor': anchor },
          value,
          change ? s('tspan.change', { dx: narrow ? 4 : 7 }, change) : ''
        ),
        more ? text(x, y + (narrow ? 29 : 32), more, 'val', anchor) : ''
      )
    )
  if (!narrow) spread(tags, 2, across - 2)
  above.forEach((row, i) => {
    for (const { item, at, change, more } of row)
      word(
        narrow ? at : A.a - 12,
        narrow ? 24 + i * rowAbove : at - (more ? 10 : 2),
        names[item.id],
        show(item.value - item.more),
        change,
        narrow ? 'middle' : 'end',
        false,
        more
      )
  })
  below.forEach((row, i) => {
    for (const { item, at } of row) word(at, A.b + 18 + i * secondRow, item.short, n(item.value / u, 0), '', 'middle')
  })
  for (const item of narrow ? [] : outs)
    if (item.id === 'pipes') svg.append(text(A.b + 14, item.at + 4, show(item.value) + ' ' + item.name, 'val'))
    else
      word(
        A.b + 14,
        item.at - 2,
        item.name,
        show(item.value),
        item.id === 'others' ? '' : changed(item.value, wasOut?.[item.id]),
        'start',
        ['tank', 'spent', 'away', 'others'].includes(item.id)
      )
  if (besides) svg.append(...ownPart(outs, { narrow, W, b: A.b, name: besides.this }))
  svg.setAttribute(
    'aria-label',
    L('Ce qui entre : ', 'What comes in: ') +
      sources
        .map(
          ({ id, value, more }) =>
            names[id] + ' ' + show(value) + (more > 0 ? ' (' + besides!.others + ' ' + show(more) + ')' : '')
        )
        .join(', ') +
      L('. Ce qui en sort : ', '. What comes out: ') +
      outs.map(item => item.name + ' ' + show(item.value)).join(', ') +
      '.'
  )
  // The picture in numbers, for the checks that compare it with the figure beside it.
  svg.dataset.in = String(sources.reduce((acc, item) => acc + item.value - item.more, 0))
  svg.dataset.out = String(
    rooms +
      f.pipes +
      f.buffer +
      taps +
      f.tank +
      f.spent +
      f.used.cooling +
      f.used.light +
      f.used.fans +
      (f.pv ? surplus(f) : 0)
  )
  return svg
}
