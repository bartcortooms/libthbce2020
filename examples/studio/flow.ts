// The heat balance drawn on the house itself: what comes in on one side, what leaves on the other, every band
// on one scale. The needs that Bbio counts are strong, everything the house does by itself is pale. The same drawing
// stands across the page, upright in half of it or lying in a row: see `Form`.
import { inspectDrawing, isShaped, measureShape } from '../../dist/index.js'
import { h, s, tooltip } from './dom.ts'
import { L, n, signed } from './i18n.ts'
import { monthsIn, tally, over, pathNames } from './budget.ts'
import { drawHouse } from './house3d.ts'
import { drawSymbol, fromTop, meetingPoints, meets } from './house-symbol.ts'
import { measure } from './house-scene.ts'
import { massing } from './model.ts'
import { describedBy } from './own.ts'
import { describedMassing } from './own-massing.ts'
import { heat, css, palette } from './color.ts'
import { animate, ease, isRange, lengthOf, spread, text } from './tools.ts'
import type { NeedRun, Run } from './types.ts'
import type { BioclimaticDeclaration, Drawing, HeatBudgetLine } from '../../dist/index.js'
import type { Part, Path } from './budget.ts'
import type { SymbolPart } from './house-symbol.ts'
import type { Massing } from './model.ts'
import type { Colour } from './color.ts'
import type { Offered } from './options.ts'

type Side = 'left' | 'right'
/** Across the whole width, upright in a column with the heat falling through it, or lying low with short words. */
export type Form = 'wide' | 'upright' | 'row'
/** What crosses a side of the house in kWh, and its place across the picture: beside the house and against it. */
interface Stream {
  id: Path
  value: number
  size: number
  /** The thickness it had in the starting house, where that is clearly another one. */
  former?: number | undefined
  room: number
  at: number
  inner: number
}
/** Signed kWh by path. */
type Balance = Partial<Record<string, number>>
/** What the drawing of a house needs: its shape when it has one, and the budget lines and area behind each part. */
interface Plan {
  shape?: Massing
  parts: Record<string, { list: HeatBudgetLine[]; area: number }>
}

const order: Record<Side, Path[]> = {
  left: ['sun', 'opaque', 'internal', 'storage', 'air', 'walls', 'roof', 'floor', 'windows', 'bridges', 'heating'],
  right: ['roof', 'air', 'windows', 'walls', 'bridges', 'floor', 'opaque', 'sun', 'internal', 'storage', 'cooling']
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
  sun: 'bay',
  cooling: 'open',
  storage: 'inertia'
}

/** The ways heat leaves through the building or with its air. */
const losses: readonly Path[] = ['air', 'walls', 'roof', 'floor', 'windows', 'bridges']
/** The loss that takes the most heat, among signed kWh by path. */
const mostOf = (values: Balance) =>
  losses.reduce<Path | undefined>(
    (most, id) => (-(values[id] ?? 0) > Math.max(0, most ? -(values[most] ?? 0) : 0) ? id : most),
    undefined
  )
/** Where most heat leaves, its share of all that leaves, and the part that loses the most for each m². */
export function largestLoss(run: NeedRun, part: Part) {
  const values = balance(run, part),
    id = mostOf(values)
  if (!id) return
  const out = Object.values(values).reduce<number>((acc, value) => acc + Math.max(0, -value!), 0),
    [densest] = losses
      .map(path => ({ path, each: lossOf(run, path, part).each ?? 0 }))
      .filter(({ each }) => each > 0)
      .toSorted((a, b) => b.each - a.each)
  return { id, value: -values[id]!, share: -values[id]! / out, densest: densest?.path }
}
/** What one part of the house loses, its share of all that leaves, and its loss for each m² of all its surface. */
export function lossOf(run: NeedRun, id: Path, part: Part) {
  const values = balance(run, part),
    value = -(values[id] ?? 0),
    out = Object.values(values).reduce<number>((acc, item) => acc + Math.max(0, -item!), 0),
    own = Object.entries(planOf(run)?.parts ?? {}).filter(([key]) => partOf(key) === id),
    area = own.reduce((acc, [, item]) => acc + item.area, 0)
  return { value, share: value / out, most: mostOf(values) === id, each: area ? value / area : undefined }
}

/** Signed kWh by path over a part of the year. */
export const balance = (run: NeedRun, part: Part): Balance =>
  Object.fromEntries(tally(run.report.heatBudget, part).map(({ id, value }) => [id, value]))

const plans = new WeakMap<Run, Plan | undefined>()
/** Areas and budget lines behind each part of the drawing. Undefined when the declaration has no plan to draw. */
function planOf(run: NeedRun) {
  if (!plans.has(run)) plans.set(run, readPlan(run))
  return plans.get(run)
}
/** What the symbol of a house without a shape stands for. Their area is not that of a drawing. */
const symbolParts = ['walls', 'windows', 'roof', 'floor'] as const
/** A study has surfaces and no shape. Each part has all its surface, and the lines that its flow adds up. */
export function readStudy(run: NeedRun): Plan | undefined {
  const { walls, windows, roofs, floors } = (run.house as BioclimaticDeclaration).building?.envelope ?? {},
    surfaces = { walls, windows, roof: roofs, floor: floors }
  if (!walls) return
  const parts: Plan['parts'] = {},
    paths = tally(run.report.heatBudget, monthsIn('year'))
  for (const id of symbolParts) {
    const { lines: list } = paths.find(path => path.id === id)!,
      area = (surfaces[id] ?? []).reduce((acc, item) => acc + item.area, 0)
    if (list.length && area > 0) parts[id] = { list, area }
  }
  return { parts }
}
/** The study's own area of a part and what it loses for each m², as they are written beside its flow. */
export function readPart(run: NeedRun, id: Path, part: Part) {
  const own = planOf(run)?.parts[id]
  if (!own) return
  const lost = own.list.reduce((acc, line) => acc + over(line, part), 0)
  return { area: own.area, lost, each: lost / own.area }
}
function readPlan(run: NeedRun): Plan | undefined {
  const own = run.inputs?.example === 'mine' ? describedBy(run.inputs) : undefined,
    shape = own ? describedMassing(own) : massing(run.house)
  if (!shape) return readStudy(run)
  // The controls say so of every house but a declaration of the visitor.
  if (run.inputs.example !== 'custom' && run.inputs.shutters) shape.shutters = true
  const lines = (...kinds: HeatBudgetLine['component'][]) =>
      run.report.heatBudget.lines.filter(line => kinds.includes(line.component)),
    parts: Plan['parts'] = {}
  const put = (id: string, list: HeatBudgetLine[], area: number) => {
    if (list.length && area > 0) parts[id] = { list, area }
  }
  function windowsOf() {
    const panes = lines('window', 'vr-box'),
      all = [...shape!.windows, ...(shape!.skylights ?? [])],
      glass = all.reduce((acc, bay) => acc + bay.areaM2, 0)
    // Where the budget counts every window together, each shows their mean, and says so.
    if (panes.every(line => line.bayIndex !== undefined))
      for (const bay of all)
        put(
          'window:' + bay.index,
          panes.filter(line => line.bayIndex === bay.index),
          bay.areaM2
        )
    else put('window', panes, glass)
  }
  if (isShaped(run.house)) {
    const { footprintM2, roofM2, roofWindowsM2 = 0, walls, step } = measureShape(run.house.shape),
      covered = ['-lower-roof', '-lower-ceiling'],
      isLower = ({ componentId }: HeatBudgetLine) => covered.some(tail => componentId?.endsWith(tail))
    shape.faces.forEach((side, edge) => {
      // One wall for the storeys on a side.
      const own = walls.filter(({ sideId }) => sideId === side),
        // Behind a garage or a lower attic it is a part of its own.
        names = own.flatMap(({ level }) =>
          ['', '-unheated-garage', '-unheated-lower-attic'].map(
            space => [run.house.id, 'part', side, level].join('-') + space
          )
        )
      put(
        'wall:' + edge,
        lines('wall').filter(line => names.includes(line.componentId!)),
        own.reduce((acc, { netM2 }) => acc + netM2, 0)
      )
    })
    windowsOf()
    put(
      'roof',
      lines('roof').filter(line => !isLower(line)),
      roofM2 - roofWindowsM2
    )
    if (step) put('roof:low', lines('roof').filter(isLower), step.lowerRoofM2)
    put('floor', lines('floor'), footprintM2)
    return { shape, parts }
  }
  const plan = shape.schematic ? undefined : inspectDrawing(run.house as Drawing)
  if (plan && plan.status !== 'ready') return { shape, parts }
  const areas: { roof: number; floor: number; walls?: number[] } = plan
    ? { roof: plan.surfaces.roofOrCeilingM2, floor: plan.surfaces.groundFloorM2 }
    : measure(shape)
  const partial = plan?.geometry.kind === 'PARTIAL_UPPER_STOREY'
  if (!partial)
    shape.faces.forEach((face, edge) => {
      // Stacked storeys share one footprint: the wall of a side is the walls of every storey on it.
      const faces = plan?.geometry.faces.filter((_, i) => i % shape.faces.length === edge),
        keys = faces ? faces.map(item => item.id) : ['wall-' + face]
      put(
        'wall:' + edge,
        lines('wall').filter(line => keys.some(key => line.componentId === run.house.id + '-part-' + key)),
        faces ? faces.reduce((acc, item) => acc + item.netLossAreaM2, 0) : areas.walls![edge]
      )
    })
  windowsOf()
  put('roof', lines('roof'), areas.roof)
  put('floor', lines('floor'), areas.floor)
  return { shape, parts }
}
const density = (plan: Plan | undefined, part: Part): Record<string, number> =>
  Object.fromEntries(
    Object.entries(plan?.parts ?? {}).map(([id, { list, area }]) => [
      id,
      list.reduce((acc, line) => acc + over(line, part), 0) / area
    ])
  )
const partOf = (id: string): Path =>
  id.startsWith('wall') ? 'walls' : id.startsWith('window') ? 'windows' : id.startsWith('roof') ? 'roof' : 'floor'
const sourceOf = (values: Record<string, number>, id: string) =>
  id in values
    ? id
    : id.startsWith('window')
      ? 'window'
      : id.startsWith('roof:low')
        ? 'roof:low'
        : id.startsWith('roof')
          ? 'roof'
          : id

/** The longest names, where their column is narrow. */
const briefNames = (open: boolean): Partial<Record<Path, string>> => ({
  bridges: L('Jonctions', 'Junctions'),
  ...(open ? { air: L('Air et ouvertures', 'Air and openings') } : {})
})

/** Said of a loss that brings heat in, and of a gain that takes it out. */
const wayOf = (id: Path, left: boolean) =>
  left
    ? ['air', 'walls', 'roof', 'floor', 'windows', 'bridges'].includes(id)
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

let azimuth = -34,
  drawn = 0
/** How thick the heat of the fullest season is drawn, in pixels. */
export const thickness = (height: number) => height * 0.494
/** Where the columns of words end and the bands begin. */
function columns(W: number, H: number, form: Form, narrow: boolean) {
  const upright = form === 'upright',
    small = form !== 'wide',
    tight = !small && W < 960,
    // Under the longest list of an upright picture every other name steps up a line, unless each has room for its own.
    stepped = narrow || W < 440,
    from = upright ? 50 : form === 'row' ? 86 : tight ? 190 : 218,
    to = upright ? H - (stepped ? 71 : 60) : W - (form === 'row' ? 88 : tight ? 204 : 234),
    mid = (from + to) / 2 + (upright ? 3 : form === 'row' ? 0 : 6)
  return { upright, small, tight, across: upright ? W : H, stepped, from, to, mid, tip: small ? 9 : 12 }
}
/** The room of the house between them. */
function houseBox(
  W: number,
  H: number,
  form: Form,
  narrow: boolean,
  { from, to, mid }: { from: number; to: number; mid: number }
) {
  if (form === 'upright') {
    const height = narrow ? H - 199 : Math.min((to - from) * 0.88, W * 0.5)
    return { width: height * 1.518, height, x: (W - height * 1.518) / 2, y: mid - height / 2 }
  }
  const row = form === 'row',
    height = row ? Math.min(H * 0.6, (to - from) * 0.46) : Math.min(H * 0.77, (to - from) * 0.66 * 0.659)
  return { width: height * 1.518, height, x: mid - height * 0.759, y: (H - height) / 2 + (row ? 4 : 11) }
}
/** The symbol of a study needs a band of its own on each side. */
function symbolBox(H: number, { from, to }: { from: number; to: number }) {
  const span = to - from,
    height = Math.min(H * 0.8, span * 0.74),
    width = Math.min(height, span * 0.62)
  return { width, height, x: (from + to - width) / 2, y: (H - height) / 2 + 2 }
}
/** Behind the house the flows fade out, so a long thin house does not show where they meet. */
function fading(id: string, W: number, H: number, upright: boolean, mid: number, reach: number) {
  const stop = (offset: number, light?: boolean) => s('stop', { offset, 'stop-color': light ? 'white' : 'black' }),
    near = mid - reach,
    far = mid + reach
  return s(
    'defs',
    s(
      'linearGradient',
      {
        id: id + 'fade',
        gradientUnits: 'userSpaceOnUse',
        x1: upright ? 0 : near,
        x2: upright ? 0 : far,
        y1: upright ? near : 0,
        y2: upright ? far : 0
      },
      stop(0, true),
      stop(0.45),
      stop(0.55),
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
  form: asked,
  narrow,
  full: thickest,
  plain,
  name,
  onPick,
  canPick,
  onLight,
  onTurn
}: {
  /** The room there is. Words and columns of words keep their size, the house and the bands take the rest. */
  W: number
  H: number
  form: Form
  /** The picture stands on a phone: its words are a little smaller. */
  narrow: boolean
  /** The thickness of all the heat of the fullest season: two pictures with the same one share their scale. */
  full: number
  /** The house has no shape: a symbol stands in its place, and the flows cross it from side to side. */
  plain: boolean
  /** What the picture shows, for who cannot see it. */
  name: string
  onPick: (key: Offered) => void
  canPick: (key: Offered | undefined) => boolean
  /** Tells the picture beside this one which part is pointed at, and how the house was turned. */
  onLight?: (part: Path | undefined) => void
  onTurn?: (azimuth: number) => void
}) {
  const form = plain && asked === 'upright' ? 'row' : asked
  const { upright, small, tight, across, stepped, from, to, mid, tip } = columns(W, H, form, narrow),
    house = plain ? symbolBox(H, { from, to }) : houseBox(W, H, form, narrow, { from, to, mid }),
    centre = plain ? house.x + house.width / 2 : mid,
    full = plain ? house.height * 0.5 : thickest,
    ends = `behind${++drawn}`
  const svg = s('svg.flow' + (small ? '.small' : ''), {
    viewBox: `0 0 ${W} ${H}`,
    role: 'group',
    style: { 'max-width': W + 'px' }
  })
  const pt = (a: number, c: number) => (upright ? c.toFixed(1) + ' ' + a.toFixed(1) : a.toFixed(1) + ' ' + c.toFixed(1))
  const bands = s('g'),
    labels = s('g'),
    top = s('g')
  svg.append(fading(ends, W, H, upright, centre, house.height * (plain ? 0.2 : upright ? 0.28 : 0.35)))
  bands.setAttribute('mask', `url(#${ends})`)
  svg.append(bands, top, labels)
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
    drawing: Pick<ReturnType<typeof drawHouse>, 'repaint' | 'face'> | undefined,
    growing = false
  const open = () => String(part) !== String(monthsIn('winter'))
  const pick = (part: Path) => {
    const key = settings[part]
    if (key && canPick(key)) onPick(key)
  }

  function mount() {
    drawing = undefined
    if (!plan?.shape) return mountSymbol()
    const turning = drawHouse(plan.shape, {
      azimuth,
      size: [house.width, house.height],
      // Where no band passes: beside the house, or between the bands that lie flat and the legend at the foot.
      dial: upright ? [-house.x - 2, -house.height * 0.42] : [-24, H - house.y - house.height - 15],
      label: L(
        'La maison. Flèches gauche et droite pour la tourner, Entrée sur une paroi pour la changer.',
        'The house. Left and right arrows turn it, Enter on a part changes it.'
      ),
      paint(id) {
        const value = dens[sourceOf(dens, id)]
        return {
          label:
            pathNames(false, false)[partOf(id)] +
            (value === undefined ? '' : ', ' + n(value, 0) + L(' kWh perdus par m²', ' kWh lost per m²')),
          colour: value === undefined ? palette.raised : css(heat(0.06 + (0.8 * Math.max(0, value)) / densMax)),
          selected: false
        }
      },
      onHover(id, event) {
        if (!id) {
          light()
          return tooltip(event)
        }
        const part = partOf(id),
          source = sourceOf(dens, id),
          value = dens[source]
        light(part)
        const area = plan!.parts[source]?.area,
          key = settings[part]
        const lowU = source === 'roof:low' ? describedBy(run.inputs).plan?.lower?.u : undefined,
          u =
            ['wall', 'glass', 'roof'].includes(key!) && canPick(key)
              ? (lowU ?? (run.inputs[key!] as number))
              : undefined
        tooltip(
          event,
          h(
            'div',
            h('b', pathNames(false, false)[part]),
            area
              ? h(
                  'div',
                  n(area, 2) + ' m²',
                  u === undefined ? '' : (key === 'glass' ? ' · Uw ' : ' · U ') + n(u, 2) + ' W/(m²·K)'
                )
              : null,
            value === undefined ? null : h('div', n(value, 0) + L(' kWh perdus par m²', ' kWh lost per m²')),
            source === 'window' ? h('div.muted', L('moyenne de toutes les fenêtres', 'mean of all the windows')) : null,
            canPick(settings[part]) ? h('div.muted', L('Cliquez pour changer', 'Click to change')) : null
          )
        )
      },
      onSelect: id => pick(partOf(id)),
      onTurn: next => {
        azimuth = next
        onTurn?.(next)
      }
    })
    for (const [key, value] of Object.entries(house)) turning.svg.setAttribute(key, String(value))
    top.replaceChildren(turning.svg)
    drawing = turning
  }
  /** The study's own area and loss of a part, for the flow and the part alike. */
  function amounts(id: Path) {
    const own = plain && readPart(run, id, part)
    return own ? [n(own.area, 1) + ' m²', n(own.each, 0) + L(' kWh perdus par m²', ' kWh lost per m²')] : []
  }
  function mountSymbol() {
    const lost = (id: Path) => n(-(target[id] ?? 0), 0) + ' kWh',
      name = (id: Path) => pathNames(false, open())[id]
    const { node, repaint } = drawSymbol(house, {
      colour(id: SymbolPart) {
        const value = dens[id]
        return value === undefined ? palette.paper : css(heat(0.06 + (0.8 * Math.max(0, value)) / densMax))
      },
      label: id => [name(id), lost(id), ...amounts(id)].join(', '),
      onHover(id, event) {
        light(id)
        tooltip(
          event,
          id && h('div', h('b', name(id)), h('div', lost(id)), ...amounts(id).map(words => h('div', words)))
        )
      },
      onFocus: light
    })
    top.replaceChildren(node)
    // It lies flat: there is nothing to turn.
    drawing = { repaint, face: () => {} }
  }
  function light(part?: Path) {
    if (part === lit) return
    lit = part
    onLight?.(part)
    svg.classList.toggle('lit', Boolean(part))
    svg
      .querySelectorAll<SVGElement>('[data-part]')
      .forEach(node => node.classList.toggle('on', node.dataset.part === part))
  }
  /** What comes in and what goes out, with the thickness of each. */
  function streams(values: Balance) {
    const sides: Record<Side, Stream[]> = { left: [], right: [] }
    for (const side of ['left', 'right'] as const)
      for (const id of order[side]) {
        const sign = side === 'left' ? 1 : -1,
          value = Math.max(0, sign * (values[id] ?? 0)),
          size = value > scale.least ? value * scale.k : 0,
          there = sign * (beside?.[id] ?? 0),
          // The change is that of the two houses, also while the bands move from one to the other.
          was = before && !growing ? Math.max(0, sign * (before[id] ?? 0)) * scale.k : undefined,
          former = formerSize(Math.max(0, sign * (target[id] ?? 0)) * scale.k, was)
        // What only the picture beside this one shows keeps its place here, so that the two compare part by part.
        if (size || former || there > scale.least)
          sides[side].push({
            id,
            value,
            size,
            former,
            room: Math.max(size, former ?? 0, there * scale.k)
          } as Stream)
      }
    return sides
  }
  /** Names closer together when they do not all fit. Two lines of words and the band itself always keep their room. */
  function fit(list: Stream[], space: number) {
    const over = list.reduce((acc, item) => acc + item.room, 0) - space,
      least = list.map(item => Math.min(item.room, Math.max(27, item.size + 1))),
      free = list.reduce((acc, item, i) => acc + item.room - least[i], 0)
    if (over > 0 && free > 0)
      list.forEach((item, i) => (item.room -= (item.room - least[i]) * Math.min(1, over / free)))
  }
  /** Gives each stream of a side its place at the outer end and against the house. */
  function place(list: Stream[], left: boolean) {
    if (plain) list.sort((a, b) => fromTop(a.id, b.id))
    const whole = list.reduce((acc, item) => acc + item.size, 0)
    if (upright)
      for (const item of list) item.room = Math.max((W - 4) / Math.max(list.length, W < 380 ? 4 : 5), item.room + 4)
    else for (const item of list) item.room = Math.max(Math.min(38, (H - 6) / list.length), item.room + (small ? 2 : 6))
    // In a row the name of the season stands over the left column.
    const low = form === 'row' && left ? 38 : 2
    if (!upright) fit(list, across - 2 - low)
    let inner = (upright ? W / 2 : H / 2 + (form === 'row' ? 4 : 8)) - whole / 2,
      outer = Math.max(low, (across - list.reduce((acc, item) => acc + item.room, 0)) / 2)
    for (const item of list) {
      item.at = Math.max(item.room / 2, outer + item.room / 2)
      outer += item.room
      item.inner = inner
      inner += item.size
    }
    spread(list, low, across - 2)
    if (plain) meetingPoints(list, house).forEach((at, i) => (list[i].inner = at - list[i].size / 2))
  }
  const isNeed = ({ id }: Stream) => id === 'heating' || id === 'cooling'
  /** The outline of a band of some thickness, along the middle of its stream. */
  function outline(item: Stream, left: boolean, w: number) {
    const c0 = item.at - w / 2,
      c1 = item.inner + (item.size - w) / 2,
      off = plain ? meets(item.id, c1 + w / 2, house) : 0,
      // Within the symbol a band runs level, so that it crosses the wall at its own part.
      edge = plain ? Math.max(off, house.width / 2) : 0,
      [a, b] = left ? [from, centre - edge] : [centre + edge, to],
      level = (left ? -1 : 1) * off + centre,
      [y0, y1] = left ? [c0, c1] : [c1, c0],
      m = a + (b - a) * (left ? 0.5 : 0.62),
      end = left ? '' : `L${pt(b + Math.min(tip, 4 + w / 2), y1 + w / 2)}`,
      inside = edge > off ? `L${pt(level, c1 + (left ? 0 : w))}L${pt(level, c1 + (left ? w : 0))}` : ''
    return `M${pt(a, y0)}C${pt(m, y0)} ${pt(m, y1)} ${pt(b, y1)}${end || inside}L${pt(b, y1 + w)}C${pt(m, y1 + w)} ${pt(m, y0 + w)} ${pt(a, y0 + w)}${left ? '' : inside}Z`
  }
  /** The band of a stream, from its name to the house or from the house to its name. */
  function ribbon(item: Stream, left: boolean, most: boolean) {
    const part = settings[item.id],
      act = part && canPick(part)
    const node = s(
      'g.stream' + (isNeed(item) ? '.strong' : '') + (act ? '.act' : ''),
      { 'data-part': item.id },
      s('path', {
        fill: palette[tones[item.id] ?? (most ? 'flow-loss-most' : 'flow-loss')],
        d: outline(item, left, item.size)
      })
    )
    node.addEventListener('pointerenter', () => light(item.id))
    node.addEventListener('pointermove', event =>
      tooltip(
        event,
        h(
          'div',
          h('b', pathNames(false, open())[item.id]),
          h(
            'div',
            n(item.value, 0) +
              ' kWh · ' +
              n((100 * item.value) / scale.sum, 0) +
              L(' % de la chaleur échangée', '% of the heat exchanged')
          ),
          ...amounts(item.id).map(words => h('div', words))
        )
      )
    )
    node.addEventListener('pointerleave', event => {
      light()
      tooltip(event)
    })
    if (act) node.addEventListener('click', () => pick(item.id))
    return node
  }
  /** What a stream has more than in the starting house, when that is worth saying. */
  function changeOf(item: Stream, left: boolean) {
    if (!before || growing) return
    const change = item.value - Math.max(0, (left ? 1 : -1) * (before[item.id] ?? 0))
    return Math.abs(change) >= 1 ? signed(change, 0) : undefined
  }
  /** The name above or under a band. When many share a narrow width, every other one steps up a line. */
  function nameAcross(item: Stream, left: boolean, name: string, stepsUp: boolean) {
    if (stepsUp && item.size < 3) return []
    const x = Math.min(W - 26, Math.max(26, item.at)),
      y = (left ? 14 : to + 26) + (stepsUp && !left ? 13 : 0),
      change = changeOf(item, left)
    return [
      text(x, y, name, 'word', 'middle'),
      text(x, y + 14, n(item.value, 0), 'val', 'middle'),
      change ? text(x, y + 28, change, 'change', 'middle') : ''
    ]
  }
  /** The name beside a band. What goes the other way than one expects says so, where there is room. */
  function nameBeside(item: Stream, left: boolean, name: string) {
    const x = left ? from - (small ? 7 : 12) : to + (small ? 14 : 22),
      anchor = left ? 'end' : 'start',
      change = changeOf(item, left)
    return [
      text(x, item.at - 2, name + (small ? '' : wayOf(item.id, left)), 'word', anchor),
      s(
        'text.val',
        { x, y: item.at + (small ? 11 : 14), 'text-anchor': anchor },
        n(item.value, 0) + (small ? '' : ' kWh'),
        change ? s('tspan.change', { dx: small ? 4 : 7 }, change) : ''
      )
    ]
  }
  function paint(values: Balance) {
    const full = pathNames(false, open()),
      words = tight ? { ...full, ...briefNames(open()) } : pathNames(small, open()),
      sides = streams(values),
      largest = mostOf(values),
      formers: SVGElement[] = []
    bands.replaceChildren()
    labels.replaceChildren()
    for (const [side, list] of Object.entries(sides)) {
      const left = side === 'left',
        close = upright && stepped && list.length > 6
      place(list, left)
      list.forEach((item, rank) => {
        // A need that is not there is worth its zero. Nothing else is said of what does not cross the house.
        if (!item.size && !item.former && !isNeed(item)) return
        if (item.former) formers.push(s('path.former', { d: outline(item, left, item.former), 'data-part': item.id }))
        if (item.size) bands.append(ribbon(item, left, !left && item.id === largest))
        const name = words[item.id]
        labels.append(
          s(
            'g.name' + ((isNeed(item) && item.size) || (!left && item.id === largest) ? '.strong' : ''),
            { 'data-part': item.id },
            ...(upright ? nameAcross(item, left, name, close && rank % 2 === 1) : nameBeside(item, left, name))
          )
        )
      })
    }
    // Over every band, so that none hides how wide its neighbour was.
    bands.append(...formers)
    const say = (list: Stream[]) =>
      list
        .filter(item => item.size)
        .map(item => full[item.id] + ' ' + n(item.value, 0) + ' kWh')
        .join(', ')
    svg.setAttribute(
      'aria-label',
      name +
        L('. Bilan de chaleur. Entre : ', '. Heat balance. Comes in: ') +
        say(sides.left) +
        L('. Sort : ', '. Goes out: ') +
        say(sides.right) +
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
    svg,
    light,
    /** Turns the house as the one beside it was turned. */
    face: (next: number) => drawing?.face(next),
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
          ? Math.max(1, Math.floor(total / ofMonth))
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
      else drawing?.repaint()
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
