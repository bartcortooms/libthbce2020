// From the meter to the rooms and the taps: what is bought, what the air or the ground adds, what is lost on the way.
import { h, s, tooltip } from './dom.ts'
import { L, n } from './i18n.ts'
import { palette } from './color.ts'
import { waterHeatersOf } from './curves.ts'
import { carriers, useNames, maker } from './energy.ts'
import { formerSize } from './flow.ts'
import { hasLift } from './home-words.ts'
import { spread, text } from './tools.ts'
import { ofWidth, phone, roomFor, within } from './screen.ts'
import type { Flows } from './energy.ts'
import type { Colour } from './color.ts'
import type { Carrier, EnergyRun, Use } from './types.ts'

/** Where the left column comes from: what is bought, the panels, the outside air, the ground and the collectors of a solar water heater. */
type Source = Carrier | 'air' | 'houseAir' | 'ground' | 'sunHeat'
/** A band on its way to the machine that makes heat, straight to a use, or away to what Cep does not count. */
type Part = [goal: 'machine' | 'away' | Use, value: number, colour: Colour, name: string, was?: number | undefined]
interface Origin {
  id: Source
  value: number
  parts: Part[]
  /** Its place across the picture. */
  c: number
}
type Outcome = 'rooms' | 'pipes' | 'taps' | 'tank' | 'spent' | 'cooling' | 'light' | 'fans' | 'away'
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
/** Short names on a phone. Beside heat from a network, “grid” (“réseau”) could mean either, so electricity has its own name. */
const sourceNames = (narrow: boolean, onNetwork: boolean) => ({
  air: narrow ? L('Pris à l’air', 'From the air') : L('Pris à l’air', 'Taken from the air'),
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
export const sizeOf = (x: Flows) =>
  carriers.reduce((acc, carrier) => acc + x.sources[carrier], 0) + x.air + x.ground + x.sunHeat + surplus(x)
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
  const tight = !narrow && W < 960,
    // In a narrow column of a computer the year stands under it on the first screen: its bands are a little shorter.
    short = narrow && !phone(),
    H = Math.round(narrow ? (short ? 328 : 352) : roomFor(326, within(326, ofWidth(W, 0.5), 760))),
    unit = f.hourly ? 'Wh' : 'kWh',
    u = f.hourly ? 1 : 1000,
    show = (value: number) => n(value / u, 0) + ' ' + unit
  const across = narrow ? W : H,
    k = (narrow ? Math.min(240, W * 0.48) : H * 0.64) / Math.max(f.hourly ? 200 : 1, full ?? sizeOf(f)),
    svg = s('svg.flow.energy', { viewBox: `0 0 ${W} ${H}`, role: 'img', style: { 'max-width': W + 'px' } })
  const pt = (a: number, c: number) => (narrow ? c.toFixed(1) + ' ' + a.toFixed(1) : a.toFixed(1) + ' ' + c.toFixed(1))
  // Between its two columns of words, the machine stands a little before the middle.
  const start = tight ? 166 : 214,
    end = W - (tight ? 224 : 238),
    centre = start + (end - start) * 0.53,
    half = within(88, (end - start) * 0.147, 120)
  const upright = short ? { a: 52, m0: 146, m1: 190, b: 284 } : { a: 52, m0: 158, m1: 202, b: 308 },
    A = narrow ? { ...upright } : { a: start, m0: centre - half, m1: centre + half, b: end },
    t = 9
  const shape = (a0: number, c0: number, a1: number, c1: number, w: number) => {
    const m = (a0 + a1) / 2
    return `M${pt(a0, c0)}C${pt(m, c0)} ${pt(m, c1)} ${pt(a1, c1)}L${pt(a1, c1 + w)}C${pt(m, c1 + w)} ${pt(m, c0 + w)} ${pt(a0, c0 + w)}Z`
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
    const node = s('path.thread', {
      'data-part': colour,
      fill: palette[colour],
      d: shape(a0, c0, a1, c1, w)
    })
    node.addEventListener('pointermove', event => tooltip(event, h('div', h('b', name), h('div', show(value)))))
    node.addEventListener('pointerleave', event => tooltip(event))
    svg.append(node)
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
  const names = sourceNames(narrow, f.sources.network > 0),
    fed = useNames(run.house),
    sources: Origin[] = []
  const airs = [
    ['air', L('Chaleur prise à l’air', 'Heat taken from the air')],
    [
      'houseAir',
      L(
        'Chaleur prise à l’air que la ventilation sort de la maison',
        'Heat taken from the air that the ventilation takes out of the house'
      )
    ]
  ] as const
  for (const [id, name] of airs) {
    const value = airOf(f, id)
    if (value >= u / 2)
      sources.push({ id, value, c: 0, parts: [['machine', value, 'from-air-pale', name, before && airOf(before, id)]] })
  }
  if (f.ground >= u / 2)
    sources.push({
      id: 'ground',
      value: f.ground,
      c: 0,
      parts: [
        [
          'machine',
          f.ground,
          'from-ground-pale',
          L('Chaleur prise au sol', 'Heat taken from the ground'),
          before?.ground
        ]
      ]
    })
  if (f.sunHeat >= u / 2)
    sources.push({
      id: 'sunHeat',
      value: f.sunHeat,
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
      value = f.sources[carrier] + extra
    if (value * k < 0.2 && carrier !== 'grid') continue
    sources.push({
      id: carrier,
      value,
      parts: [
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
    thick = Math.max(narrow ? Math.max(142, wordRoom(maker(run)) + 8) : 66, inside + 16),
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
  const rooms = f.given - f.pipes,
    taps = f.water - f.tank
  const outs = (
    [
      [
        'rooms',
        f.hourly ? L('Envoyé au chauffage', 'Sent to the heating') : L('Chaleur dans les pièces', 'Heat in the rooms'),
        L('Pièces', 'Rooms'),
        rooms,
        'made-heating'
      ],
      ['pipes', L('perdus en route', 'lost on the way'), '', f.pipes, 'made-pipes'],
      [
        'taps',
        f.hourly
          ? L('Envoyé à l’eau chaude', 'Sent to the hot water')
          : L('Eau chaude aux robinets', 'Hot water at the taps'),
        f.hourly ? L('Eau', 'Water') : L('Robinets', 'Taps'),
        taps,
        'made-water'
      ],
      [
        'tank',
        waterHeatersOf(run)
          ? L('Perdu par les ballons et les tuyaux', 'Lost by the tanks and pipes')
          : L('Perdu par le ballon et les tuyaux', 'Lost by the tank and pipes'),
        L('Pertes', 'Losses'),
        f.tank,
        'made-lost'
      ],
      // Beside electric heaters and the element, only the pump of the collectors uses electricity that is no heat.
      f.sunHeat
        ? ['spent', L('Pompe des capteurs', 'Pump of the collectors'), L('Pompe', 'Pump'), f.spent, 'void']
        : ['spent', L('Perdu par l’appareil', 'Lost by the appliance'), L('Appareil', 'Unit'), f.spent, 'void'],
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
        : Math.max(id === 'pipes' ? 20 : 35, value * k + 7),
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

  const changed = (value: number, was: number | undefined) =>
    before && was !== undefined && Math.abs(value - was) / u >= 0.5
      ? (value > was ? '+' : '−') + n(Math.abs(value - was) / u, 0)
      : ''
  const wasOf = (id: Source) =>
    id === 'air' || id === 'houseAir'
      ? before && airOf(before, id)
      : id === 'ground' || id === 'sunHeat'
        ? before?.[id]
        : id === 'sun'
          ? before && before.sources.sun + surplus(before)
          : before?.sources[id]
  const tags = sources.map(item => ({
    item,
    at: item.c + (item.value * k) / 2,
    change: changed(item.value, wasOf(item.id)),
    room: 36
  }))
  // On a phone the names stand over and under the picture. They keep to its width by themselves, whatever the bands do.
  if (narrow) {
    for (const tag of tags)
      tag.room = Math.max(wordRoom(names[tag.item.id]), wordRoom(show(tag.item.value) + tag.change) + 4)
    const usual = tags.map(tag => Math.max(92, tag.room))
    if (usual.reduce((a, b) => a + b, 0) <= across - 4) tags.forEach((tag, i) => (tag.room = usual[i]))
  }
  const over = narrow ? inRows(tags, across) : [tags],
    under = narrow
      ? inRows(
          outs
            .filter(item => item.id !== 'pipes')
            .map(item => ({ item, at: item.at, room: Math.max(wordRoom(item.short), wordRoom(n(item.value / u, 0))) })),
          across
        )
      : []
  if (over.length > 1) A.a += secondRow
  if (under.length > 1) A.b -= secondRow

  // The machine sits on the flows it joins, level with what feeds it.
  const into = sources
      .flatMap(item => item.parts.filter(part => part[0] === 'machine').map(part => part[1]))
      .reduce((a, b) => a + b, 0),
    off = into * k < 0.6
  const first = sources.find(item => item.parts.some(part => part[0] === 'machine'))
  // In an hour when the machine rests, nothing feeds it.
  const machineAt =
    beside && first
      ? Math.max(1, first.c + inside - thick - 6)
      : Math.max(1, Math.min(across - thick - 1, (first?.c ?? 40) - 8 - (thick - inside - 16) / 2 + (narrow ? 0 : 6)))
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
    block(
      A.a,
      item.c,
      item.value * k,
      (
        {
          air: 'from-air',
          houseAir: 'from-air',
          ground: 'from-ground',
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
    rooms: before.given - before.pipes,
    pipes: before.pipes,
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
      stream(A.m1, exit, A.b, item.at - item.w / 2, item.w, item.colour, item.name, item.value, wasOut?.[item.id])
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
    my = narrow ? (A.m0 + A.m1) / 2 : machineAt + thick / 2
  const made = f.given + f.water,
    eaten = f.used.heating + f.used.water,
    ratio = !off && eaten > 0 && made > 0 ? n(made / eaten, made / eaten < 1.05 ? 2 : 1) : undefined
  svg.append(text(mx, my + (ratio ? (narrow ? -4 : -10) : 5), maker(run), 'word machineName', 'middle'))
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
    faint?: boolean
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
        )
      )
    )
  if (!narrow) spread(tags, 2, across - 2)
  over.forEach((row, i) => {
    for (const { item, at, change } of row)
      word(
        narrow ? at : A.a - 12,
        narrow ? 24 + i * secondRow : at - 2,
        names[item.id],
        show(item.value),
        change,
        narrow ? 'middle' : 'end'
      )
  })
  under.forEach((row, i) => {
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
        changed(item.value, wasOut?.[item.id]),
        'start',
        ['tank', 'spent', 'away'].includes(item.id)
      )
  svg.setAttribute(
    'aria-label',
    L('Ce qui entre : ', 'What comes in: ') +
      sources.map(item => names[item.id] + ' ' + show(item.value)).join(', ') +
      L('. Ce qui en sort : ', '. What comes out: ') +
      outs.map(item => item.name + ' ' + show(item.value)).join(', ') +
      '.'
  )
  // The picture in numbers, for the checks that compare it with the figure beside it.
  svg.dataset.in = String(sources.reduce((acc, item) => acc + item.value, 0))
  svg.dataset.out = String(
    rooms + f.pipes + taps + f.tank + f.spent + f.used.cooling + f.used.light + f.used.fans + (f.pv ? surplus(f) : 0)
  )
  return svg
}
