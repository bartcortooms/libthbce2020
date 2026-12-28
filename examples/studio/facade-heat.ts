// The heat of a study around its own building. The year is one building in two lights: on the left a winter evening, with
// the heat that leaves, and on the right a summer day, with the heat that comes in. What makes up for each stands under it
// as a bar. A single part of the year has one light, and both ways of the heat beside it. All of it is on one scale.
import { drawFacades, heightOf, lightsOf, topAt, widthOf } from './facade.ts'
import { firstSide, shapeOfStudy } from './study-shape.ts'
import { directionOf } from './unfolded.ts'
import { formerSize } from './flow.ts'
import { clamp, h, s, tooltip } from './dom.ts'
import { L, n, signed } from './i18n.ts'
import { monthsIn, pathNames } from './budget.ts'
import { palette } from './color.ts'
import { balance, mostOf, opensIn, readPart } from './losses.ts'
import { animate, ease, isRange, lengthOf, text } from './tools.ts'
import type { Hour } from './facade.ts'
import type { Elevation, SideNumber, StudyShape } from './study-shape.ts'
import type { Part, Path } from './budget.ts'
import type { Balance } from './losses.ts'
import type { Colour } from './color.ts'
import type { NeedRun } from './types.ts'

/** Where a stream stands: beside the building, over its roof or under its floor. The sun comes down at a slant. */
type Place = 'left' | 'right' | 'up' | 'down' | 'sky'
interface Stream {
  id: Path
  half: Half
  place: Place
  value: number
  size: number
  former?: number | undefined
  /** Its top edge against the building and at the edge of the picture. */
  inner: number
  outer: number
  /** How far it stays level from the edge of the picture: past its own name and the one under it. */
  level: number
}
/** One half of the picture: what it shows, over which part of the year. */
interface Half {
  key: 'left' | 'right'
  part: Part
  hour: Hour
}

const leaving: Path[] = ['air', 'windows', 'walls', 'bridges', 'opaque', 'sun', 'internal', 'storage', 'cooling'],
  entering: Path[] = ['sun', 'internal', 'storage', 'air', 'windows', 'walls', 'bridges', 'roof', 'floor', 'heating'],
  through: Path[] = ['walls', 'roof', 'floor', 'windows', 'bridges']
const tones: Partial<Record<Path, Colour>> = {
  sun: 'sun',
  opaque: 'sun',
  internal: 'people',
  storage: 'mass',
  heating: 'heating',
  cooling: 'cooling'
}
const isNeed = (id: Path) => id === 'heating' || id === 'cooling'
const all: Path[] = ['sun', 'opaque', 'internal', 'heating', 'air', ...through, 'storage', 'cooling']
const incoming = (values: Balance) => Object.values(values).reduce<number>((acc, value) => acc + Math.max(0, value!), 0)
/** What crosses in one direction, in kWh above zero. */
const crossing = (values: Balance, id: Path, way: 1 | -1) => Math.max(0, way * (values[id] ?? 0))

let made = 0
/** The ground goes on to the edges of the page, as the air does. */
const bleed = 30
/** The side that somebody chose to see, for each building. */
const chosen = new WeakMap<object, SideNumber>()

/** The room of the picture, for any side of the building: they share one scale, so that the page keeps still. */
function roomOf({ elevations }: StudyShape, W: number, H: number) {
  const small = W < 600,
    widest = Math.max(...elevations.map(({ facades }) => widthOf(facades))),
    highest = Math.max(...elevations.map(({ facades }) => heightOf(facades))),
    lowest = Math.min(...elevations.flatMap(({ facades }) => facades.map(({ height }) => height))),
    line = small ? 16 : 19,
    head = small ? 56 : 62,
    foot = small ? 38 : 46,
    // A long block takes more of the width, and leaves enough for the words beside it.
    share = small ? 0.41 : widest / highest > 2.4 ? 0.56 : 0.48,
    scale = Math.min((W * share) / widest, (H - head - foot) / highest),
    // All the heat of the fullest season stays beside the walls, also beside those of a low house.
    names = 5 * (line + 5),
    full = Math.min(Math.max(34, 0.95 * lowest * scale), H - foot - names, small ? 104 : 168),
    height = Math.round(Math.min(H, Math.max(head + highest * scale, full + names) + foot))
  return { small, line, scale, full, height, ground: height - foot, body: lowest * scale }
}

export function facadePicture({
  W,
  H,
  run: first,
  parts,
  name
}: {
  W: number
  H: number
  run: NeedRun
  /** The two seasons of the year, or one part of it. */
  parts: { winter: Part; summer: Part } | { only: Part; hour: Hour }
  /** What the picture shows, for who cannot see it. */
  name: string
}) {
  const shape = shapeOfStudy(first.house)!,
    year = 'winter' in parts,
    halves: [Half, Half] = year
      ? [
          { key: 'left', part: parts.winter, hour: 'dusk' },
          { key: 'right', part: parts.summer, hour: 'day' }
        ]
      : [
          { key: 'left', part: parts.only, hour: parts.hour },
          { key: 'right', part: parts.only, hour: parts.hour }
        ],
    { small, line, scale: metre, full, height, ground, body } = roomOf(shape, W, H),
    id = `facade${++made}`,
    mid = W / 2,
    svg = s('svg.flow.facades' + (small ? '.small' : ''), { viewBox: `0 0 ${W} ${height}`, role: 'group' }),
    fades = s('defs'),
    soil = s('g'),
    bands = s('g'),
    building = s('g'),
    labels = s('g'),
    accounts = year ? h('div.exchange') : undefined,
    root = h('div.facadeBox' + (year ? '.split' : ''), { style: { 'max-width': W + 'px' } }, svg, accounts)
  svg.append(fades, soil, bands, building, labels)

  let run = first,
    side = chosen.get(first.house) ?? firstSide(shape)!.side,
    current: [Balance, Balance] | undefined,
    target: [Balance, Balance],
    before: [Balance, Balance] | undefined,
    stop: (() => void) | undefined,
    growing = false,
    scale = { k: 0, wider: 1, most: 1 },
    lit: Path | undefined,
    edges = { left: 0, right: W },
    /** The top of the sun through the windows, at the edge. */
    sunAt = Infinity
  const elevation = (): Elevation => shape.elevations.find(item => item.side === side) ?? shape.elevations[0]
  const namesOf = (part: Part, short = false) => pathNames(short, opensIn(part), run.house)
  /** Over a stream there is room for a few words. The whole name comes with what is pointed at. */
  function labelOf({ id: path, half: { part }, place: at }: Stream) {
    const beside = at === 'left' ? edges.left : at === 'right' ? W - edges.right : W,
      short = small || beside < 215 || path === 'bridges' || path === 'roof' || path === 'internal',
      // A loss that brings heat in, and a gain that takes it out, say so.
      out = at === 'left' || at === 'up' || at === 'down',
      turned = out ? ['sun', 'opaque', 'internal'].includes(path) : ['air', ...through].includes(path)
    return (
      namesOf(part, short)[path] + (turned && !small ? (out ? L(' (sort)', ' (out)') : L(' (entre)', ' (in)')) : '')
    )
  }
  const amountOf = (value: number) => n(value, 0) + (small ? '' : ' kWh')
  /** About how wide the name and the amount of a stream are. */
  const lengthOfLabel = (item: Stream) => (labelOf(item).length + amountOf(item.value).length + 1) * (small ? 6.3 : 7.2)

  // ---- The building
  function build() {
    const { facades, glassM2, bearing } = elevation(),
      width = widthOf(facades) * metre,
      left = mid - width / 2,
      spot = { left, ground, scale: metre },
      clip = (key: string, x: number) =>
        s('clipPath', { id: id + key }, s('rect', { x, y: 0, width: mid + bleed, height })),
      earth = (hour: Hour, x: number, w: number) =>
        s('rect', { x, y: ground, width: w, height: height - ground, fill: `url(#${id}${hour}soil)` })
    edges = { left, right: left + width }
    const [a] = halves,
      lights = year
        ? halves.map(half =>
            s('g', { 'clip-path': `url(#${id}${half.key})` }, ...drawFacades(facades, spot, half.hour, id))
          )
        : drawFacades(facades, spot, a.hour, id),
      facing = L('Façade ', '') + directionOf(bearing) + L('', ' front')
    soil.replaceChildren(
      ...(year
        ? halves.map(({ hour }, i) => earth(hour, i ? mid : -bleed, mid + bleed))
        : [earth(a.hour, -bleed, W + 2 * bleed)])
    )
    building.replaceChildren(
      s('defs', clip('left', -bleed), clip('right', mid), ...lightsOf(id)),
      ...lights,
      s('path.soilLine', { d: `M${-bleed} ${ground}H${W + bleed}` }),
      text(
        year ? mid + (small ? 10 : 14) : mid + width * 0.08,
        ground + (small ? 16 : 19),
        facing.charAt(0).toUpperCase() +
          facing.slice(1) +
          (small ? '' : L(`, ${n(glassM2, 0)} m² de fenêtres`, `, ${n(glassM2, 0)} m² of windows`)),
        'facing'
      )
    )
  }

  // ---- The heat
  /** A colour that is full against the building and gone where the heat is lost, or where it comes from. */
  function fade({ id: path, half, place }: Stream, way: 'in' | 'out') {
    const loss = !tones[path] && way === 'out',
      [near, far] = (loss ? ['loss-warm', 'loss-cold'] : [tones[path] ?? 'loss-warm', tones[path] ?? 'loss-cold']) as [
        Colour,
        Colour
      ],
      key = id + half.key + path,
      [x1, y1, x2, y2] = {
        left: [edges.left, 0, 0, 0],
        right: [edges.right, 0, W, 0],
        up: [0, roofAt('up'), 0, roofAt('up') - 44],
        sky: [0, roofAt('sky'), 0, roofAt('sky') - 44],
        down: [0, ground, 0, height]
      }[place],
      stop = (offset: number, colour: Colour, opacity: number) =>
        s('stop', { offset, 'stop-color': palette[colour], 'stop-opacity': opacity })
    fades.append(
      s(
        'linearGradient',
        { id: key, gradientUnits: 'userSpaceOnUse', x1, y1, x2, y2 },
        stop(0, near, isNeed(path) ? 1 : 0.92),
        stop(0.5, far, isNeed(path) ? 0.9 : loss ? 0.75 : 0.6),
        stop(1, far, isNeed(path) ? 0.75 : 0.16)
      )
    )
    return `url(#${key})`
  }
  /** What crosses the building in this half, with its thickness. */
  function streamsOf(half: Half, values: Balance, was: Balance | undefined, goal: Balance): Stream[] {
    const out = !year || half.key === 'left',
      into = !year || half.key === 'right',
      list: Stream[] = []
    const add = (path: Path, way: 1 | -1, place: Place) => {
      const value = crossing(values, path, way),
        size = value > 0.005 * scale.most ? value * scale.k : 0,
        former =
          was && !growing
            ? formerSize(crossing(goal, path, way) * scale.k, crossing(was, path, way) * scale.k)
            : undefined
      if (size || former || (!year && isNeed(path)))
        list.push({ id: path, half, place, value, size, former, inner: 0, outer: 0, level: 0 })
    }
    if (out && half.key === 'left') {
      for (const path of leaving) add(path, -1, 'left')
      add('roof', -1, 'up')
      add('floor', -1, 'down')
    }
    if (into && half.key === 'right') {
      add('opaque', 1, 'sky')
      for (const path of entering) add(path, 1, 'right')
    }
    return list
  }
  /** Gives the streams beside the building their place: close together against the wall, and apart at their names. */
  function place(list: Stream[], key: 'left' | 'right') {
    const own = list.filter(item => item.place === key),
      sizes = own.map(({ size, former = 0 }) => Math.max(1.5, size, former)),
      whole = own.reduce((acc, { size }) => acc + size, 0),
      thick = sizes.reduce((acc, size) => acc + size, 0),
      // The name of the sun on the roof stands over that.
      highest = key === 'right' ? Math.max(4, roofAt('sky') - (small ? 26 : 32)) : small ? 4 : 8,
      room = ground - 5 - highest - (key === 'right' ? 24 : 0),
      gap = clamp((room - thick - own.length * line) / Math.max(1, own.length), 2, small ? 9 : 13),
      taken = thick + own.length * (line + gap) - gap,
      // The sun stands high: what comes in begins higher than it arrives.
      wanted = ground - body / 2 - taken / 2 - (key === 'right' ? (small ? 26 : 44) : 6)
    /** Lays them out from some height down, and gives the lowest edge. */
    function lay(outer: number) {
      let inner = Math.min(ground - 2 - whole, ground - body / 2 - whole / 2)
      own.forEach((item, i) => {
        item.inner = inner
        item.outer = outer + line
        item.level = Math.max(lengthOfLabel(item) - 8, own[i + 1] ? lengthOfLabel(own[i + 1]) + 4 : 0)
        if (item.id === 'sun' && key === 'right') sunAt = item.outer
        inner += item.size
        outer += line + sizes[i] + gap
        // The light of the sun goes down to the wall, and passes over the next name.
        if (item.id === 'sun' && key === 'right' && own[i + 1]) {
          const reach = W - edges.right,
            falls = ((item.inner - item.outer) * Math.min(reach, lengthOfLabel(own[i + 1]))) / reach
          outer += clamp(falls - gap + 2, 0, 32)
        }
      })
      return outer - gap
    }
    let start = clamp(wanted, highest, Math.max(highest, ground - 5 - taken)),
      under = lay(start) - (ground - 5)
    // Higher up the light falls more steeply and takes more room, so once is not always enough.
    for (let i = 0; i < 6 && under > 0.5 && start > 2; i++) {
      start = Math.max(2, start - under)
      under = lay(start) - (ground - 5)
    }
  }
  const p = (x: number, y: number) => x.toFixed(1) + ' ' + y.toFixed(1)
  /** The outline of a stream of some thickness. Its point says which way the heat goes. */
  function outline(item: Stream, size: number) {
    const { place: at, inner, outer } = item,
      tip = Math.min(size / 2 + 1, small ? 6 : 9)
    if (at === 'up' || at === 'down') {
      const x = middleOf(at),
        way = at === 'up' ? -1 : 1,
        from = at === 'up' ? roofAt(at) + 6 : ground,
        to = at === 'up' ? roofAt(at) - (small ? 26 : 34) : height - 12
      return `M${p(x - size / 2, from)}V${to}L${p(x, to + way * tip)}L${p(x + size / 2, to)}V${from}Z`
    }
    if (at === 'sky') {
      const x = middleOf(at),
        lean = small ? 11 : 16,
        [from, to] = [skyTop(), roofAt(at) + 6]
      return `M${p(x + lean - size / 2, from)}L${p(x + lean + size / 2, from)}L${p(x + size / 2, to)}L${p(x - size / 2, to)}Z`
    }
    const left = at === 'left',
      way = left ? -1 : 1,
      wall = (left ? edges.left : edges.right) - way * 8,
      end = left ? 2 : W - 2
    if (item.id === 'sun' && !left)
      // Light goes straight.
      return `M${p(wall, inner)}L${p(end, outer)}V${(outer + size).toFixed(1)}L${p(wall, inner + size)}Z`
    const start = wall + way * 8,
      // Level along the names, and from there to the wall.
      level = end - way * Math.min(Math.abs(end - start) * (small ? 0.72 : 0.7), item.level),
      bend = (start + level) / 2,
      // What leaves ends in a point, and what comes in has the same point cut out of its tail.
      flat = left ? end + tip : end,
      point = left ? end : end - tip
    return (
      `M${p(wall, inner)}H${start.toFixed(1)}C${p(bend, inner)} ${p(bend, outer)} ${p(level, outer)}H${flat.toFixed(1)}` +
      `L${p(point, outer + size / 2)}L${p(flat, outer + size)}H${level.toFixed(1)}C${p(bend, outer + size)} ${p(bend, inner + size)} ${p(start, inner + size)}H${wall.toFixed(1)}Z`
    )
  }
  const middleOf = (at: 'up' | 'down' | 'sky') => edges.left + (edges.right - edges.left) * (at === 'sky' ? 0.75 : 0.25)
  /** The top of the roof under a stream: two volumes can have two heights. */
  const roofAt = (at: 'up' | 'sky') => ground - topAt(elevation().facades, (middleOf(at) - edges.left) / metre) * metre
  /** Where the light on the roof begins. On a low building it reaches over the name of the sun through the windows. */
  const skyTop = () => Math.min(roofAt('sky') - (small ? 30 : 40), small ? Infinity : sunAt - 27)
  /** The place of a name: over the far end of its stream, or beside the one over the roof and under the floor. */
  function spotOf({ place: at, size, former = 0, outer }: Stream): [number, number, 'start' | 'middle' | 'end'] {
    if (at === 'left') return [2, outer - 5, 'start']
    if (at === 'right') return [W - 2, outer - 5, 'end']
    const x = middleOf(at),
      beside = Math.max(size, former) / 2 + 8
    if (at === 'down') return [x - beside, height - (small ? 14 : 18), 'end']
    if (at === 'sky') return small ? [x + 14, skyTop() - 6, 'middle'] : [x + beside + 16, skyTop() + 2, 'start']
    return small ? [x, roofAt(at) - 36, 'middle'] : [x - beside, roofAt(at) - 20, 'end']
  }
  /** The change since the house before, when it is worth saying. */
  function changeOf({ id: path, half, value, place: at }: Stream) {
    const was = before?.[half.key === 'left' ? 0 : 1]
    if (!was || growing) return
    const change = value - crossing(was, path, at === 'left' || at === 'up' || at === 'down' ? -1 : 1)
    return Math.abs(change) >= 1 ? signed(change, 0) : undefined
  }
  function draw(item: Stream, most: Path | undefined) {
    const { id: path, half, place: at, value, size, former } = item,
      out = at === 'left' || at === 'up' || at === 'down',
      strong = (isNeed(path) && size > 0) || (out && path === most),
      part = { 'data-part': path },
      [x, y, anchor] = spotOf(item),
      node = text(x, y, labelOf(item) + ' ', 'word', anchor)
    node.append(s('tspan.val', amountOf(value)))
    const change = changeOf(item)
    if (change) node.append(s('tspan.change', { dx: small ? 3 : 6 }, change))
    if (size)
      bands.append(
        s(
          'g.stream' + (isNeed(path) ? '.strong' : ''),
          {
            ...part,
            'data-half': half.key,
            role: 'img',
            tabindex: 0,
            'aria-label': [namesOf(half.part)[path], n(value, 0) + ' kWh', ...amounts(path, half.part)].join(', ')
          },
          s('path', { fill: fade(item, out ? 'out' : 'in'), d: outline(item, size) })
        )
      )
    if (former) bands.append(s('path.former', { ...part, d: outline(item, former) }))
    labels.append(s('g.name' + (strong ? '.strong' : ''), { ...part, 'data-half': half.key }, node))
  }
  function paint(values: [Balance, Balance]) {
    for (const group of [fades, bands, labels]) group.replaceChildren()
    halves.forEach((half, i) => {
      const list = streamsOf(half, values[i], before?.[i], target[i]),
        most = mostOf(values[i])
      place(list, half.key)
      for (const item of list) draw(item, most)
    })
    accounts?.replaceChildren(...halves.map((half, i) => exchange(half, values[i])))
    relight()
  }

  // ---- What makes up for it, under each season
  function exchange(half: Half, values: Balance) {
    const winter = half.key === 'left',
      way = winter ? 1 : -1,
      unit = small ? '' : L(', en kWh', ', in kWh'),
      // The two bars share one scale.
      whole = Math.max(...target.map(incoming)),
      sorts: [ids: Path[], name: string][] = winter
        ? [
            [['sun', 'opaque'], L('Soleil', 'Sun')],
            [['internal'], L('Occupants', 'People')],
            [['storage'], L('Masse', 'Mass')],
            [['air', ...through], L('Air et parois', 'Air and walls')],
            [['heating'], L('Chauffage', 'Heating')]
          ]
        : [
            [['air'], L('Air', 'Air')],
            [through, L('Parois et fenêtres', 'Walls and windows')],
            [['storage'], L('Masse', 'Mass')],
            [['sun', 'opaque', 'internal'], L('Rayonnement', 'Radiation')],
            [['cooling'], L('Froid', 'Cooling')]
          ],
      sum = all.reduce((acc, path) => acc + crossing(values, path, way), 0),
      tone = (path: Path) => palette[tones[path] ?? 'loss-cold'],
      groups = sorts
        .map(([ids, label]) => ({
          label,
          own: ids.map(path => ({ path, value: crossing(values, path, way) })).filter(({ value }) => value > 0)
        }))
        .map(group => ({ ...group, value: group.own.reduce((acc, { value }) => acc + value, 0) })),
      shown = groups
        // A sliver stands in the bar without a name beside it.
        .filter(({ value, own }) => value > 0.02 * sum || own.some(({ path }) => isNeed(path)))
    return h(
      'div.exchanged',
      { 'data-half': half.key },
      h(
        'p',
        winter
          ? L('Chaleur remplacée par', 'Heat replaced by') + unit
          : L('Chaleur évacuée par', 'Heat removed by') + unit
      ),
      h(
        'div.exchangeBar',
        { style: { width: (100 * sum) / whole + '%' } },
        ...groups.flatMap(({ own }) =>
          own.map(({ path, value }) =>
            h('i', {
              'data-part': path,
              'data-half': half.key,
              tabindex: 0,
              role: 'img',
              'aria-label': namesOf(half.part)[path] + ', ' + n(value, 0) + ' kWh',
              style: { flex: value + ' 0 0', background: tone(path) }
            })
          )
        )
      ),
      h(
        'ul',
        ...shown.map(({ label, own, value }) =>
          h(
            'li',
            {
              class: own.some(({ path }) => isNeed(path)) ? 'need' : '',
              'data-parts': own.map(({ path }) => path).join(' ')
            },
            h('i', { style: { background: tone(own[0].path) } }),
            label + ' ',
            h('b', n(value, 0))
          )
        )
      )
    )
  }

  // ---- What is pointed at
  /** The study's own area of a part, and what each square metre of it loses. */
  function amounts(path: Path, part: Part) {
    const own = readPart(run, path, part)
    return own ? [n(own.area, 1) + ' m²', n(own.each, 0) + L(' kWh perdus par m²', ' kWh lost per m²')] : []
  }
  function wordsOf(path: Path, half: Half, value: number) {
    const sum = incoming(target[half.key === 'left' ? 0 : 1])
    return h(
      'div',
      h('b', namesOf(half.part)[path]),
      h(
        'div',
        n(value, 0) + ' kWh · ' + n((100 * value) / sum, 0) + L(' % de la chaleur échangée', '% of the heat exchanged')
      ),
      ...amounts(path, half.part).map(words => h('div', words))
    )
  }
  function relight() {
    for (const node of [svg, accounts]) {
      node?.classList.toggle('lit', Boolean(lit))
      node
        ?.querySelectorAll<HTMLElement>('[data-part], [data-parts]')
        .forEach(item =>
          item.classList.toggle(
            'on',
            Boolean(lit) && (item.dataset.part ?? item.dataset.parts!).split(' ').includes(lit!)
          )
        )
    }
  }
  function light(path?: Path) {
    if (path === lit) return
    lit = path
    relight()
  }
  const partAt = (event: Event) => (event.target as Element).closest?.<HTMLElement>('[data-part][data-half]')
  function point(node: HTMLElement | null | undefined, event: { clientX: number; clientY: number }) {
    const path = node?.dataset.part as Path | undefined
    light(path)
    if (!path) return tooltip()
    const i = node!.dataset.half === 'left' ? 0 : 1
    tooltip(event as MouseEvent, wordsOf(path, halves[i], Math.abs(target[i][path] ?? 0)))
  }
  root.addEventListener('pointermove', event => point(partAt(event), event))
  root.addEventListener('pointerleave', () => point(undefined, { clientX: 0, clientY: 0 }))
  root.addEventListener('focusin', event => {
    const node = partAt(event)
    // A click has its pointer: only the keyboard asks for the words here.
    if (!node?.matches(':focus-visible')) return
    const box = node.getBoundingClientRect()
    point(node, { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 })
  })
  root.addEventListener('focusout', () => point(undefined, { clientX: 0, clientY: 0 }))

  // ---- The other sides
  const buttons = shape.elevations.map(({ side: own, bearing }) =>
      h(
        'button',
        {
          type: 'button',
          'data-key': 'side-' + own,
          'aria-label': L('Façade ', '') + directionOf(bearing) + L('', ' front'),
          onclick: () => {
            side = own
            chosen.set(run.house, own)
            press()
            build()
            paint(current!)
          }
        },
        directionOf(bearing, small)
      )
    ),
    press = () =>
      buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(shape.elevations[i].side === side)))
  press()
  build()

  const both = (item: NeedRun): [Balance, Balance] => [balance(item, halves[0].part), balance(item, halves[1].part)]
  const say = (values: Balance, way: 1 | -1, part: Part) =>
    all
      .filter(path => crossing(values, path, way) >= 0.5)
      .map(path => namesOf(part)[path] + ' ' + n(crossing(values, path, way), 0) + ' kWh')
      .join(', ')
  function describe() {
    const seasons = year ? [L('Hiver', 'Winter'), L('Été', 'Summer')] : [name]
    svg.setAttribute(
      'aria-label',
      [
        year ? name : '',
        ...seasons.map(
          (season, i) =>
            season +
            L('. Entre : ', '. Comes in: ') +
            say(target[i], 1, halves[i].part) +
            L('. Sort : ', '. Goes out: ') +
            say(target[i], -1, halves[i].part)
        )
      ]
        .filter(Boolean)
        .join('. ') + '.'
    )
  }
  /** The scale of the seasons, a wider one for a month, and a thinner one for days that hold more than a season. */
  function measure(houses: NeedRun[]) {
    const most = (spans: Part[]) =>
        Math.max(1e-6, ...houses.flatMap(item => spans.map(span => incoming(balance(item, span))))),
      season = most([monthsIn('winter'), monthsIn('summer')]),
      here = most(halves.map(({ part }) => part)),
      ofMonth = most(Array.from({ length: 12 }, (_, month) => [month])),
      { part } = halves[0],
      short = !year && (isRange(part) ? lengthOf(part) <= 31 && here <= ofMonth * 1.0001 : part.length === 1),
      wider = short
        ? Math.max(1, Math.floor(season / ofMonth))
        : here > season * 1.0001
          ? 1 / Math.ceil(here / season)
          : 1
    scale = { k: (full / season) * wider, wider, most: here }
  }
  const blend = (a: Balance, b: Balance, t: number): Balance =>
    Object.fromEntries(Object.keys(b).map(path => [path, (a[path] ?? 0) + ((b[path] ?? 0) - (a[path] ?? 0)) * t]))

  return {
    svg: root,
    light,
    shape,
    /** The buttons for the sides, when there are several. */
    sides: buttons.length > 1 ? buttons : undefined,
    roofIsAssumed: () => elevation().facades.some(({ roof }) => roof === 'assumed'),
    show(next: NeedRun, reference: NeedRun | undefined, others: NeedRun[] = []) {
      run = next
      growing = false
      measure([next, ...others])
      target = both(next)
      before = reference ? both(reference) : undefined
      describe()
      stop?.()
      const start = current
      if (!start) return paint((current = target))
      stop = animate(700, t => {
        current = [blend(start[0], target[0], ease(t)), blend(start[1], target[1], ease(t))]
        paint(current)
      })
    },
    /** The year adding up: finished months, and the share of the running one. */
    grow(month: number, share: number) {
      stop?.()
      growing = true
      current = halves.map(({ part }) => {
        const months = isRange(part) ? [] : part,
          done = balance(
            run,
            months.filter(item => item < month)
          ),
          running = balance(run, months.includes(month) ? [month] : [])
        return Object.fromEntries(all.map(path => [path, (done[path] ?? 0) + (running[path] ?? 0) * share]))
      }) as [Balance, Balance]
      paint(current)
    },
    moved: () => Boolean(bands.querySelector('.former')),
    wider: () => scale.wider
  }
}
