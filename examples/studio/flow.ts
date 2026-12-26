// The heat balance around the model of the house: what comes in on the left, what leaves on the right, and through the
// roof and the floor where these are. Every band is on one scale. The needs that Bbio counts are strong, everything the
// house does by itself is pale. The bands lie under the model and the words over it.
import { flatsOf } from './home-words.ts'
import { h, s, tooltip } from './dom.ts'
import { L, n, signed } from './i18n.ts'
import { monthsIn, pathNames } from './budget.ts'
import { drawSymbol } from './house-symbol.ts'
import { describedBy } from './own.ts'
import { heat, css, palette } from './color.ts'
import { balance, density, losses, mostOf, opensIn, partOf, planOf, readPart, sourceOf } from './losses.ts'
import { standHouse } from './standing.ts'
import { animate, ease, isRange, lengthOf, text } from './tools.ts'
import type { NeedRun } from './types.ts'
import type { Part, Path } from './budget.ts'
import type { SymbolPart } from './house-symbol.ts'
import type { Balance, Plan } from './losses.ts'
import type { Colour } from './color.ts'
import type { Sun } from './model-view.ts'
import type { Seam } from './model.ts'
import type { Offered } from './options.ts'

/** Where a band meets the picture. The roof and the floor have a side of their own, whichever way their heat goes. */
type Side = 'left' | 'right' | 'up' | 'down'
/** What crosses a side of the house in kWh, and its place: `at` the edge of the picture, `inner` against the house. */
interface Stream {
  id: Path
  value: number
  size: number
  /** It brings heat in. */
  enters: boolean
  /** The thickness it had in the starting house, where that is clearly another one. */
  former?: number | undefined
  /** Its thickness here or in the picture beside this one, whichever is the larger. */
  room: number
  at: number
  inner: number
}

/** From top to bottom. The sun stands high; what is added or removed by a system lies at the foot. */
const order: Record<Side, Path[]> = {
  left: ['sun', 'opaque', 'internal', 'storage', 'air', 'windows', 'walls', 'bridges', 'heating'],
  right: ['air', 'windows', 'walls', 'bridges', 'opaque', 'sun', 'internal', 'storage', 'cooling'],
  up: ['roof'],
  down: ['floor']
}
const tones: Partial<Record<Path, Colour>> = {
  sun: 'flow-sun',
  opaque: 'flow-opaque',
  internal: 'flow-people',
  storage: 'flow-mass',
  heating: 'heating',
  cooling: 'cooling'
}
/** The setting behind a part of the picture. */
const settings: Partial<Record<Path, Offered>> = {
  walls: 'wall',
  roof: 'roof',
  windows: 'glass',
  air: 'q4',
  floor: 'slab',
  bridges: 'joint',
  sun: 'bay',
  cooling: 'open',
  storage: 'inertia'
}

/** Said of a loss that brings heat in, and of a gain that takes it out. */
const wayOf = (id: Path, enters: boolean) =>
  enters
    ? losses.includes(id)
      ? L(' (entre)', ' (coming in)')
      : ''
    : ['sun', 'internal'].includes(id)
      ? L(' (sort)', ' (going out)')
      : ''

/** A change of thickness that the eye finds beside the band itself, in pixels. Less is written and not drawn. */
const clear = 3
/** The former thickness of a band, or nothing where the two would look alike. */
export const formerSize = (size: number, was: number | undefined) =>
  was !== undefined && Math.abs(was - size) >= clear ? was : undefined

/** The north, as it lies on the table: the needle turns with the house. */
function compass() {
  const needle = s('g', s('path.needle', { d: 'M0-7L3 5L0 3L-3 5Z' }))
  return {
    node: s('svg.compass', { viewBox: '-12 -12 24 24', 'aria-hidden': 'true' }, s('circle', { r: 11 }), needle),
    turn: (azimuth: number) => needle.setAttribute('transform', `rotate(${azimuth.toFixed(1)})`)
  }
}

/** Where a junction is, in words. */
function seamName(kind: Seam) {
  const edges = {
      garage: L('Bord du garage sur le mur', 'Edge of the garage on the wall'),
      sunspace: L('Bord de la véranda sur le mur', 'Edge of the sunspace on the wall'),
      party: L('Rencontre avec la maison voisine', 'Where the house next door meets ours')
    },
    names: Record<Seam, string> = {
      wallFloor: L('Jonction des murs et du sol', 'Where walls meet the ground floor'),
      wallRoof: L('Jonction des murs et du toit', 'Where walls meet the roof'),
      intermediateFloor: L('Jonction des murs et du plancher d’étage', 'Where walls meet the upper floor'),
      outsideCorner: L('Angle de deux murs', 'Corner of two walls'),
      insideCorner: L('Angle rentrant de deux murs', 'Inside corner of two walls'),
      ridge: L('Faîtage', 'Ridge of the roof'),
      lowerWallRoof: L('Jonction des murs et du toit bas', 'Where walls meet the lower roof'),
      roofStep: L('Pied du mur de l’étage', 'Foot of the upper wall'),
      garageEdge: edges.garage,
      garageTop: edges.garage,
      garageCeilingEdge: L('Bord du plancher au-dessus du garage', 'Edge of the floor over the garage'),
      sunspaceEdge: edges.sunspace,
      sunspaceTop: edges.sunspace,
      partyWallCorner: edges.party,
      partyWallRecess: edges.party,
      partyWallStep: edges.party
    }
  return names[kind]
}

let azimuth = -34,
  drawn = 0
/** How the pictures of the house are turned, all of them alike. */
export const facing = () => azimuth
export const turnAll = (next: number) => (azimuth = next)

/** The places of a picture: its words at the edges, and the house in the middle. */
function placesOf(W: number, H: number) {
  const small = W < 860,
    // The words keep their size: what is left is for the house, and for the bands on their way to it.
    words = small ? Math.max(78, Math.min(110, W * 0.27)) : Math.min(300, W * 0.24),
    head = small ? 30 : 40,
    foot = small ? 26 : 34,
    room = small ? Math.min(W - 2 * words - 4, 460) : Math.min(W - 1.8 * words, W * 0.52),
    height = H - head - foot,
    width = Math.min(room, height * 1.5),
    level = head + height * 0.5
  return {
    small,
    words,
    from: 2,
    to: W - 2,
    mid: W / 2,
    level,
    /** Where the heat of the roof and of the floor ends: beside the house, and not at the far edge of a high picture. */
    top: Math.max(3, level - Math.max(width * 0.36 + (small ? 46 : 58), height * 0.42)),
    bottom: Math.min(H - 3, level + Math.max(width * 0.36 + (small ? 42 : 54), height * 0.42)),
    house: { x: (W - width) / 2, y: head, width, height }
  }
}
/** Under the house the bands fade out, so that nothing shows where they meet. */
function fading(id: string, W: number, H: number, mid: number, reach: number) {
  const stop = (offset: number, light?: boolean) => s('stop', { offset, 'stop-color': light ? 'white' : 'black' })
  return s(
    'defs',
    s(
      'linearGradient',
      { id: id + 'fade', gradientUnits: 'userSpaceOnUse', x1: mid - reach, x2: mid + reach, y1: 0, y2: 0 },
      stop(0, true),
      stop(0.4),
      stop(0.6),
      stop(1, true)
    ),
    s(
      'mask',
      { id, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: W, height: H },
      s('rect', { width: W, height: H, fill: `url(#${id}fade)` })
    )
  )
}

export function flowPicture({
  W,
  H,
  full,
  most: widest = full,
  plain,
  name,
  sun,
  onPick,
  canPick,
  onLight,
  onTurn
}: {
  /** The room there is. Words keep their size, the house and the bands take the rest. */
  W: number
  H: number
  /** The thickness of all the heat of the fullest season: two pictures with the same one share their scale. */
  full: number
  /** The thickness there is room for, when that is more: a month can then have a wider scale. */
  most?: number
  /** The house has no shape: a symbol stands in its place. */
  plain: boolean
  /** What the picture shows, for who cannot see it. */
  name: string
  /** Where the light on the model comes from. */
  sun: (run: NeedRun) => Sun
  onPick: (key: Offered) => void
  canPick: (key: Offered | undefined) => boolean
  /** Tells the picture beside this one which part is pointed at, and how the house was turned. */
  onLight?: (part: Path | undefined) => void
  onTurn?: (azimuth: number) => void
}) {
  const places = placesOf(W, H),
    { small, from, to, mid, level, house, top: high, bottom: low } = places,
    ends = `under${++drawn}`,
    layer = (kind: string) => s('svg.flow' + kind + (small ? '.small' : ''), { viewBox: `0 0 ${W} ${H}` }),
    under = layer('.bands'),
    over = layer('.names'),
    bands = s('g', { mask: `url(#${ends})` }),
    poles = s('g'),
    symbol = s('g'),
    labels = s('g'),
    dial = compass(),
    root = h('div.flowBox', { role: 'group', style: { 'max-width': W + 'px', 'aspect-ratio': `${W} / ${H}` } })
  under.append(fading(ends, W, H, mid, house.width * 0.12), poles, bands)
  over.append(symbol, labels)
  root.append(under, over)
  let run: NeedRun,
    plan: Plan | undefined,
    part: Part = [],
    before: Balance | undefined,
    beside: Balance | undefined,
    current: Balance = {},
    target: Balance = {},
    stop: (() => void) | undefined,
    scale: { least: number; sum: number; k: number; wider: number },
    lit: Path | undefined,
    dens: Record<string, number>,
    densMax: number,
    model: ReturnType<typeof standHouse> | undefined,
    drawing: { repaint: () => void } | undefined,
    growing = false,
    streams = new Map<Path, Stream>()
  const open = () => opensIn(part)
  const acts = (id: Path) => canPick(settings[id])
  const pick = (id: Path) => {
    if (acts(id)) onPick(settings[id]!)
  }
  const colourOf = (value: number) => css(heat(0.06 + (0.8 * Math.max(0, value)) / densMax))
  /** What a square metre of window loses: a junction is drawn as the strip of window that loses the same. */
  function glazed() {
    const panes = Object.entries(plan?.parts ?? {}).filter(([id]) => id.startsWith('window')),
      area = panes.reduce((sum, [, item]) => sum + item.area, 0)
    return area ? panes.reduce((sum, [id, item]) => sum + dens[id] * item.area, 0) / area : undefined
  }
  const lost = (value: number) => n(value, 0) + L(' kWh perdus par m²', ' kWh lost per m²')

  function seamWords(kind: Seam) {
    const wide = n(100 * plan!.shape!.seams![kind]!, 0)
    return h(
      'div',
      h('b', seamName(kind)),
      h(
        'div',
        L(
          `Perd autant qu’une fenêtre large de ${wide} cm sur toute sa longueur`,
          `Loses as much as a window ${wide} cm wide along all of it`
        )
      ),
      acts('bridges') ? h('div.muted', L('Cliquez pour changer', 'Click to change')) : null
    )
  }
  /** What is known of a part of the house, beside the pointer. */
  function partWords(id: string) {
    if (id.startsWith('bridge:')) return seamWords(id.slice(7) as Seam)
    const key = partOf(id),
      source = sourceOf(dens, id),
      value = dens[source],
      area = plan!.parts[source]?.area,
      setting = settings[key],
      lowU = source === 'roof:low' ? describedBy(run.inputs).plan?.lower?.u : undefined,
      u =
        ['wall', 'glass', 'roof'].includes(setting!) && canPick(setting)
          ? (lowU ?? (run.inputs[setting!] as number))
          : undefined
    return h(
      'div',
      h('b', pathNames(false, false, run.house)[key]),
      area
        ? h(
            'div',
            n(area, 2) + ' m²',
            u === undefined ? '' : (setting === 'glass' ? ' · Uw ' : ' · U ') + n(u, 2) + ' W/(m²·K)'
          )
        : null,
      value === undefined ? null : h('div', lost(value)),
      source === 'window' ? h('div.muted', L('moyenne de toutes les fenêtres', 'mean of all the windows')) : null,
      acts(key) ? h('div.muted', L('Cliquez pour changer', 'Click to change')) : null
    )
  }
  function streamWords({ id, value }: Stream) {
    return h(
      'div',
      h('b', pathNames(false, open(), run.house)[id]),
      h(
        'div',
        n(value, 0) +
          ' kWh · ' +
          n((100 * value) / scale.sum, 0) +
          L(' % de la chaleur échangée', '% of the heat exchanged')
      ),
      ...amounts(id).map(words => h('div', words)),
      acts(id) ? h('div.muted', L('Cliquez pour changer', 'Click to change')) : null
    )
  }
  /** The band or the name under the pointer, where the house is not. */
  const streamAt = (event: Event) =>
    // A turn may begin on a band and passes over others: it points at none.
    root.dataset.turning === undefined
      ? ((event.target as Element).closest?.<SVGElement>(':is(.stream, .name)[data-part]')?.dataset.part as
          Path | undefined)
      : undefined
  function point(id: string | undefined, event: PointerEvent) {
    const stream = id ? undefined : event.type === 'pointerleave' ? undefined : streamAt(event),
      known = stream && streams.get(stream)
    light(id ? partOf(id) : stream)
    root.classList.toggle('acts', Boolean((id && acts(partOf(id))) || (stream && acts(stream))))
    if (id) tooltip(event, partWords(id))
    else if (known) tooltip(event, streamWords(known))
    else if (!(event.target as Element).closest?.('.symbolPart')) tooltip(event)
  }
  root.addEventListener('click', event => {
    const id = streamAt(event)
    if (id) pick(id)
  })
  if (plain)
    for (const type of ['pointermove', 'pointerleave'] as const)
      root.addEventListener(type, event => {
        if (!(event.target as Element).closest?.('.symbolPart')) point(undefined, event)
      })

  function mount() {
    model?.node.remove()
    model = undefined
    symbol.replaceChildren()
    dial.node.toggleAttribute('hidden', !plan?.shape)
    dial.turn(azimuth)
    if (!plan?.shape) return mountSymbol()
    model = standHouse(plan.shape, {
      azimuth,
      sun: sun(run),
      surface: root,
      label: L(
        'La maison. Flèches gauche et droite pour la tourner, Entrée sur une paroi pour la changer.',
        'The house. Left and right arrows turn it, Enter on a part changes it.'
      ),
      paint(id) {
        const value = partOf(id) === 'bridges' ? glazed() : dens[sourceOf(dens, id)]
        return {
          label: pathNames(false, false, run.house)[partOf(id)] + (value === undefined ? '' : ', ' + lost(value)),
          colour: value === undefined ? palette.card : colourOf(value)
        }
      },
      onHover: point,
      onSelect: id => pick(partOf(id)),
      onTurn: next => {
        azimuth = next
        dial.turn(next)
        onTurn?.(next)
      }
    })
    under.after(model.node)
    model.size(W, H, house)
    drawing = model
  }
  /** The study's own area and loss of a part, for the flow and the part alike. */
  function amounts(id: Path) {
    const own = plain && readPart(run, id, part)
    return own ? [n(own.area, 1) + ' m²', lost(own.each)] : []
  }
  function mountSymbol() {
    const all = (id: Path) => n(-(target[id] ?? 0), 0) + ' kWh',
      name = (id: Path) => pathNames(false, open(), run.house)[id],
      height = house.height * 0.86,
      width = Math.min(house.width * 0.86, height),
      { node, repaint } = drawSymbol(
        { width, height, x: mid - width / 2, y: house.y + house.height * 0.07 },
        {
          colour(id: SymbolPart) {
            const value = dens[id]
            return value === undefined ? palette.paper : colourOf(value)
          },
          label: id => [name(id), all(id), ...amounts(id)].join(', '),
          onHover(id, event) {
            light(id)
            tooltip(
              event,
              id && h('div', h('b', name(id)), h('div', all(id)), ...amounts(id).map(words => h('div', words)))
            )
          },
          onFocus: light
        },
        flatsOf(run.house) !== undefined
      )
    symbol.replaceChildren(node)
    // It lies flat: there is nothing to turn.
    drawing = { repaint }
  }
  function light(part?: Path) {
    if (part === lit) return
    lit = part
    onLight?.(part)
    model?.mark(part && (id => partOf(id) === part))
    for (const svg of [under, over]) {
      svg.classList.toggle('lit', Boolean(part))
      svg
        .querySelectorAll<SVGElement>('[data-part]')
        .forEach(node => node.classList.toggle('on', node.dataset.part === part))
    }
  }
  /** What crosses each side, with the thickness of each. */
  function sidesOf(values: Balance) {
    const sides: Record<Side, Stream[]> = { left: [], right: [], up: [], down: [] }
    const add = (side: Side, id: Path, sign: number) => {
      const value = Math.max(0, sign * (values[id] ?? 0)),
        size = value > scale.least ? value * scale.k : 0,
        there = sign * (beside?.[id] ?? 0),
        // The change is that of the two houses, also while the bands move from one to the other.
        was = before && !growing ? Math.max(0, sign * (before[id] ?? 0)) * scale.k : undefined,
        former = formerSize(Math.max(0, sign * (target[id] ?? 0)) * scale.k, was)
      // What only the picture beside this one shows keeps its place here, so that the two compare part by part.
      if (!size && !former && there <= scale.least && !isNeed(id)) return
      const room = Math.max(size, former ?? 0, there * scale.k)
      sides[side].push({ id, value, size, enters: sign > 0, former, room, at: 0, inner: 0 })
    }
    for (const id of order.left) if (id !== 'cooling') add('left', id, 1)
    for (const id of order.right) add('right', id, -1)
    for (const side of ['up', 'down'] as const)
      for (const id of order[side]) add(side, id, (values[id] ?? 0) > 0 ? 1 : -1)
    return sides
  }
  const isNeed = (id: Path) => id === 'heating' || id === 'cooling'
  /** The height of a name over its band. */
  const line = small ? 17 : 21
  /** Gives each band of a side its place at the edge and against the house. */
  function place(list: Stream[]) {
    const top = small ? 4 : 12,
      foot = H - (small ? 14 : 10),
      whole = list.reduce((acc, item) => acc + item.size, 0),
      taken = list.reduce((acc, item) => acc + Math.max(1.5, item.room) + line, 0),
      free = Math.max(0, foot - top - taken),
      gap = Math.min(free / Math.max(1, list.length), small ? 34 : 40),
      squeeze = Math.min(1, (foot - top - list.length * line) / Math.max(1, taken - list.length * line))
    let inner = level - whole / 2,
      outer = Math.max(
        top,
        Math.min(level - (taken + gap * (list.length - 1)) / 2, foot - taken - gap * (list.length - 1))
      )
    for (const item of list) {
      const room = Math.max(1.5, item.room) * squeeze
      item.at = outer + line + room / 2
      outer += line + room + gap
      item.inner = inner + item.size / 2
      inner += item.size
    }
  }
  /** The outline of a band of some thickness along its middle, from the edge of the picture to the house. */
  function outline(item: Stream, left: boolean, w: number) {
    const way = left ? 1 : -1,
      edge = left ? from : to,
      flat = edge + way * places.words * 0.86,
      m = (flat + mid) / 2,
      tip = Math.min(w / 2 + 3, small ? 7 : 10),
      half = w / 2,
      [y0, y1] = [item.at, item.inner],
      // What leaves ends in a point; what comes in has the same point cut out of its tail.
      start = edge + (item.enters === left ? 0 : way * tip),
      notch = item.enters === left ? edge + way * tip * 0.7 : edge,
      p = (x: number, y: number) => x.toFixed(1) + ' ' + y.toFixed(1)
    return `M${p(notch, y0)}L${p(start, y0 - half)}L${p(flat, y0 - half)}C${p(m, y0 - half)} ${p(m, y1 - half)} ${p(mid, y1 - half)}L${p(mid, y1 + half)}C${p(m, y1 + half)} ${p(m, y0 + half)} ${p(flat, y0 + half)}L${p(start, y0 + half)}Z`
  }
  /** Through the roof and the floor the heat goes straight up or down. */
  function upright(item: Stream, up: boolean, w: number) {
    const edge = up ? high : low,
      way = up ? 1 : -1,
      tip = Math.min(w / 2 + 3, small ? 7 : 10),
      start = edge + (item.enters ? 0 : way * tip),
      notch = item.enters ? edge + way * tip * 0.7 : edge,
      p = (x: number, y: number) => x.toFixed(1) + ' ' + y.toFixed(1)
    return `M${p(mid, notch)}L${p(mid - w / 2, start)}V${level}H${(mid + w / 2).toFixed(1)}V${start.toFixed(1)}Z`
  }
  const shapeOf = (item: Stream, side: Side, w: number) =>
    side === 'up' || side === 'down' ? upright(item, side === 'up', w) : outline(item, side === 'left', w)
  /** What a stream has more than in the starting house, when that is worth saying. */
  function changeOf(item: Stream) {
    if (!before || growing) return
    const change = item.value - Math.max(0, (item.enters ? 1 : -1) * (before[item.id] ?? 0))
    return Math.abs(change) >= 1 ? signed(change, 0) : undefined
  }
  /**
   * Where the amount and the change of a band stand when they leave the line of its name. Where the picture is small a
   * longer line would run into the house or over its band. What changed then stands on the band, or under a thin one, and
   * beside the house so does an amount that has no room. In a low picture, as on a phone, the next name follows at once
   * under a thin band: there the change ends the line.
   */
  function linesOf(item: Stream, side: Side, words: string, { room, y }: { room: number; y: number }) {
    if (!small || side === 'up' || side === 'down') return {}
    const next = {
        x: side === 'left' ? from + 10 : to - 10,
        y: room > 17 ? item.at + 4.5 : item.at + room / 2 + 13
      },
      beside = Math.abs(y - level) < house.width * 0.36
    const long = (words + ' ' + n(item.value, 0)).length * 6.7
    if (beside && long > house.x + 6) return { amount: next }
    // A band that rises to the house would run through the end of its own name.
    if (item.inner < item.at - room && H > 250 && long > places.words * 0.86 + 20) return { amount: next }
    return room > 17 || H > 250 ? { change: next } : {}
  }
  /** In a narrow picture the bands of the sides pass close to the upright ones: the names stand past the ends of these. */
  const past = W < 350 && high > 18 && low < H - 18
  /** The name and the amount over the end of a band, or beside the head of an upright one. */
  function label(item: Stream, side: Side, words: string) {
    const change = changeOf(item),
      room = Math.max(1.5, Math.max(item.size, item.former ?? 0)),
      gap = small ? 5 : 7,
      [x, y, anchor] = {
        left: [from, item.at - room / 2 - gap, 'start'],
        right: [to, item.at - room / 2 - gap, 'end'],
        up: past ? [mid, high - 5, 'middle'] : [mid + room / 2 + gap + 2, high + (small ? 11 : 13), 'start'],
        down: past ? [mid, low + 14, 'middle'] : [mid + room / 2 + gap + 2, low - 3, 'start']
      }[side] as [number, number, 'start' | 'middle' | 'end'],
      node = text(x, y, words + (small ? '' : wayOf(item.id, item.enters)) + ' ', 'word', anchor)
    const { amount, change: moved } = linesOf(item, side, words, { room, y })
    node.append(
      s(
        'tspan.val' + (amount && isNeed(item.id) && item.size > 17 ? '.onNeed' : ''),
        amount ?? {},
        n(item.value, 0) + (small ? '' : ' kWh')
      )
    )
    if (change) {
      // On the red of heating and the blue of cooling the words are white.
      const onNeed = moved && isNeed(item.id) && item.size > 17 ? '.onNeed' : ''
      node.append(s('tspan.change' + onNeed, moved ?? { dx: small ? 4 : 6 }, change))
    }
    return node
  }
  /** One stream: its band, how wide it was, and its name. */
  function draw(item: Stream, side: Side, name: string, most: boolean) {
    streams.set(item.id, item)
    const act = acts(item.id) ? '.act' : '',
      need = isNeed(item.id),
      part = { 'data-part': item.id }
    if (item.size)
      (side === 'up' || side === 'down' ? poles : bands).append(
        s(
          'g.stream' + (need ? '.strong' : '') + act,
          part,
          s('path', {
            fill: palette[tones[item.id] ?? (most ? 'flow-loss-most' : 'flow-loss')],
            d: shapeOf(item, side, item.size)
          })
        )
      )
    labels.append(s('g.name' + ((need && item.size) || most ? '.strong' : '') + act, part, label(item, side, name)))
    return item.former ? [s('path.former', { d: shapeOf(item, side, item.former), ...part })] : []
  }
  function paint(values: Balance) {
    const full = pathNames(false, open(), run.house),
      words = small ? pathNames(true, open()) : full,
      sides = sidesOf(values),
      largest = mostOf(values),
      formers: SVGElement[] = []
    streams = new Map()
    for (const group of [bands, poles, labels]) group.replaceChildren()
    for (const [side, list] of Object.entries(sides) as [Side, Stream[]][]) {
      if (side === 'left' || side === 'right') place(list)
      // A need that is not there is worth its zero. Nothing else is said of what does not cross the house.
      for (const item of list.filter(({ size, former, id }) => size || former || isNeed(id)))
        formers.push(...draw(item, side, words[item.id], !item.enters && item.id === largest))
    }
    // Over every band, so that none hides how wide its neighbour was.
    bands.append(...formers)
    const say = (enters: boolean) =>
      Object.values(sides)
        .flat()
        .filter(item => item.size && item.enters === enters)
        .map(item => full[item.id] + ' ' + n(item.value, 0) + ' kWh')
        .join(', ')
    root.setAttribute(
      'aria-label',
      name +
        L('. Bilan de chaleur. Entre : ', '. Heat balance. Comes in: ') +
        say(true) +
        L('. Sort : ', '. Goes out: ') +
        say(false) +
        '.'
    )
  }
  const blend = (a: Balance, b: Balance, t: number) =>
    Object.fromEntries(
      [...new Set([...Object.keys(a), ...Object.keys(b)])].map(id => [
        id,
        (a[id] ?? 0) + ((b[id] ?? 0) - (a[id] ?? 0)) * t
      ])
    )
  const incoming = (values: Balance) =>
    Object.values(values).reduce<number>((acc, value) => acc + Math.max(0, value!), 0)

  return {
    svg: root,
    light,
    /** Turns the house as the one beside it was turned. */
    face(next: number) {
      dial.turn(next)
      model?.face(next)
    },
    /** Which way is north. A symbol has none. */
    dial: dial.node,
    hasPlan: () => Boolean(plan?.shape),
    /**
     * Shows a house over a part of the year. `reference` is the starting house, `others` share its scale, and `partner`
     * is the part in the picture beside this one.
     */
    show(next: NeedRun, nextPart: Part, reference: NeedRun | undefined, others: NeedRun[] = [], partner?: Part) {
      const samePart = JSON.stringify(part) === JSON.stringify(nextPart),
        oldPlan = plan && JSON.stringify(plan.shape),
        known = Boolean(run)
      run = next
      part = nextPart
      plan = planOf(next)
      growing = false
      const houses = [next, ...others],
        all = houses.map(item => balance(item, part)),
        most = (spans: Part[]) =>
          Math.max(1e-6, ...houses.flatMap(item => spans.map(span => incoming(balance(item, span))))),
        darkest = (spans: Part[]) =>
          Math.max(1e-6, ...houses.flatMap(item => spans.flatMap(span => Object.values(density(planOf(item), span)))))
      // The two seasons share one scale, so they compare by eye. A month would be a thread on it: the months, and days
      // that are no more than a month, have a wider scale of their own, by a whole number that the picture gives. Days
      // that hold more than a season have a thinner one.
      const seasons = [monthsIn('winter'), monthsIn('summer')],
        singles = Array.from({ length: 12 }, (_, month) => [month]),
        here = Math.max(...all.map(incoming)),
        total = most(seasons),
        ofMonth = most(singles),
        short = isRange(part) ? lengthOf(part) <= 31 && here <= ofMonth * 1.0001 : part.length === 1,
        wider = short
          ? Math.max(1, Math.floor((total * widest) / (ofMonth * full)))
          : here > total * 1.0001
            ? 1 / Math.ceil(here / total)
            : 1
      scale = {
        least: 0.004 * here,
        sum: Math.max(1e-6, incoming(all[0])),
        k: (full / total) * wider,
        wider
      }
      dens = density(plan, part)
      densMax = Math.max(darkest(short ? singles : seasons), darkest([part]))
      before = reference ? balance(reference, part) : undefined
      beside = partner && balance(next, partner)
      target = all[0]
      if (!known || oldPlan !== (plan && JSON.stringify(plan.shape))) mount()
      else {
        model?.light(sun(run))
        drawing?.repaint()
      }
      stop?.()
      if (!Object.keys(current).length || !samePart) {
        current = target
        paint(current)
        return
      }
      const start = current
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
    top: () => (Object.keys(dens ?? {}).length ? densMax : undefined),
    /** Whether some band was clearly thinner or thicker in the starting house. */
    moved: () =>
      Boolean(before) &&
      Object.keys({ ...before, ...target }).some(id =>
        [1, -1].some(
          sign =>
            formerSize(
              Math.max(0, sign * (target[id] ?? 0)) * scale.k,
              Math.max(0, sign * (before![id] ?? 0)) * scale.k
            ) !== undefined
        )
      ),
    /** How many times wider than those of a season the bands are drawn, below 1 when they are thinner. */
    wider: () => scale.wider
  }
}
/** How thick the heat of the fullest season is drawn, in pixels, so that it stays within the house. */
export const thickness = (W: number, H: number) => {
  const { house } = placesOf(W, H)
  return Math.min(house.height, house.width * 0.72) * 0.7
}
