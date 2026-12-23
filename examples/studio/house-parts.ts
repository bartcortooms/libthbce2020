// What the pictures of Bbio draw on a house: the balance of a part of the year, and the lines of the budget and the area
// behind each part of the drawing. The closed and the opened house share it.
import { inspectDrawing, isShaped, measureShape } from '../../dist/index.js'
import { h, tooltip } from './dom.ts'
import { L, n } from './i18n.ts'
import { monthsIn, over, pathNames, tally } from './budget.ts'
import { css, heat, palette } from './color.ts'
import { measure } from './house-scene.ts'
import { massing } from './model.ts'
import type { Drawing, HeatBudgetLine } from '../../dist/index.js'
import type { Part, Path } from './budget.ts'
import type { Massing } from './model.ts'
import type { Offered } from './options.ts'
import type { NeedRun, Run } from './types.ts'

/** Signed kWh by path. */
export type Balance = Partial<Record<string, number>>
/** What the drawing of a house needs: its shape, and the budget lines and area behind each part. */
export interface Plan {
  shape: Massing
  parts: Record<string, { list: HeatBudgetLine[]; area: number }>
}

/** The setting behind a part of the picture. */
export const settings: Partial<Record<Path, Offered>> = {
  walls: 'wall',
  roof: 'roof',
  windows: 'glass',
  air: 'q4',
  sun: 'bay',
  cooling: 'open',
  storage: 'inertia'
}

/** Signed kWh by path over a part of the year. */
export const balance = (run: NeedRun, part: Part): Balance =>
  Object.fromEntries(tally(run.report.heatBudget, part).map(({ id, value }) => [id, value]))

const plans = new WeakMap<Run, Plan | undefined>()
/** Areas and budget lines behind each part of the drawing. Undefined when the declaration has no plan to draw. */
export function planOf(run: NeedRun) {
  if (!plans.has(run)) plans.set(run, readPlan(run))
  return plans.get(run)
}
function readPlan(run: NeedRun): Plan | undefined {
  const shape = massing(run.house)
  if (!shape) return
  const lines = (...kinds: HeatBudgetLine['component'][]) =>
      run.report.heatBudget.lines.filter(line => kinds.includes(line.component)),
    parts: Plan['parts'] = {}
  const put = (id: string, list: HeatBudgetLine[], area: number) => {
    if (list.length && area > 0) parts[id] = { list, area }
  }
  function windowsOf() {
    const panes = lines('window', 'vr-box'),
      glass = shape!.windows.reduce((acc, bay) => acc + bay.areaM2, 0)
    // Where the budget counts every window together, each shows their mean, and says so.
    if (panes.every(line => line.bayIndex !== undefined))
      for (const bay of shape!.windows)
        put(
          'window:' + bay.index,
          panes.filter(line => line.bayIndex === bay.index),
          bay.areaM2
        )
    else put('window', panes, glass)
  }
  if (isShaped(run.house)) {
    const { footprintM2, roofM2, walls } = measureShape(run.house.shape)
    shape.faces.forEach((side, edge) => {
      // One wall for the storeys on a side.
      const own = walls.filter(({ sideId }) => sideId === side),
        names = own.map(({ level }) => [run.house.id, 'part', side, level].join('-'))
      put(
        'wall:' + edge,
        lines('wall').filter(line => names.includes(line.componentId!)),
        own.reduce((acc, { netM2 }) => acc + netM2, 0)
      )
    })
    windowsOf()
    put('roof', lines('roof'), roofM2)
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
export const density = (plan: Plan | undefined, part: Part): Record<string, number> =>
  Object.fromEntries(
    Object.entries(plan?.parts ?? {}).map(([id, { list, area }]) => [
      id,
      list.reduce((acc, line) => acc + over(line, part), 0) / area
    ])
  )
export const partOf = (id: string): Path =>
  id.startsWith('wall') ? 'walls' : id.startsWith('window') ? 'windows' : id.startsWith('roof') ? 'roof' : 'floor'
export const sourceOf = (values: Record<string, number>, id: string) =>
  id in values ? id : id.startsWith('window') ? 'window' : id.startsWith('roof') ? 'roof' : id

/** One balance on its way to another. */
export const blend = (a: Balance, b: Balance, t: number): Balance =>
  Object.fromEntries(
    [...new Set([...Object.keys(a), ...Object.keys(b)])].map(id => [
      id,
      (a[id] ?? 0) + ((b[id] ?? 0) - (a[id] ?? 0)) * t
    ])
  )
/** All the heat that comes in. */
export const incoming = (values: Balance) =>
  Object.values(values).reduce<number>((acc, value) => acc + Math.max(0, value!), 0)
/** The most heat that comes into one of these houses over one of these parts of the year. */
export const fullest = (houses: NeedRun[], spans: Part[]) =>
  Math.max(1e-6, ...houses.flatMap(item => spans.map(span => incoming(balance(item, span)))))
/** The most that one square metre of them loses. */
export const darkest = (houses: NeedRun[], spans: Part[]) =>
  Math.max(1e-6, ...houses.flatMap(item => spans.flatMap(span => Object.values(density(planOf(item), span)))))
export const seasonsOf = (): Part[] => [monthsIn('winter'), monthsIn('summer')]

/** The kWh that the sun brings through each window, by its rank. Undefined when the budget counts them together. */
export function windowSun(run: NeedRun, part: Part) {
  const lines = run.report.heatBudget.lines.filter(line => solar.includes(line.component))
  if (!lines.length || lines.some(line => line.bayIndex === undefined)) return
  const values: number[] = []
  for (const line of lines) values[line.bayIndex!] = (values[line.bayIndex!] ?? 0) + over(line, part)
  return values
}
const solar: HeatBudgetLine['component'][] = [
  'solar-gain-air',
  'solar-gain-surface',
  'solar-gain-mass',
  'glazing-reemission-credit'
]

/** What a flow is worth, for the pointer: its name, its kWh and its share of all the heat of the picture. */
export const flowTip = (name: string, value: number, sum: number) =>
  h(
    'div',
    h('b', name),
    h(
      'div',
      n(value, 0) + ' kWh · ' + n((100 * value) / sum, 0) + L(' % de la chaleur échangée', '% of the heat exchanged')
    )
  )

/** How a drawn house looks and answers: each part has the colour of the heat it loses, and its setting behind it. */
export function houseView({
  plan,
  run,
  values,
  darkest,
  canPick,
  light,
  pick
}: {
  plan: () => Plan | undefined
  run: () => NeedRun
  /** kWh lost per m², by part, and the most that a colour stands for. */
  values: () => Record<string, number>
  darkest: () => number
  canPick: (key: Offered | undefined) => boolean
  light: (part?: Path) => void
  pick: (part: Path) => void
}) {
  return {
    label: L(
      'La maison. Flèches gauche et droite pour la tourner, Entrée sur une paroi pour la changer.',
      'The house. Left and right arrows turn it, Enter on a part changes it.'
    ),
    paint(id: string) {
      const value = values()[sourceOf(values(), id)]
      return {
        label:
          pathNames(false, false)[partOf(id)] +
          (value === undefined ? '' : ', ' + n(value, 0) + L(' kWh perdus par m²', ' kWh lost per m²')),
        colour: value === undefined ? palette.raised : css(heat(0.06 + (0.8 * Math.max(0, value)) / darkest())),
        selected: false
      }
    },
    onHover(id: string | undefined, event: PointerEvent) {
      if (!id) {
        light()
        return tooltip(event)
      }
      const part = partOf(id),
        source = sourceOf(values(), id),
        value = values()[source]
      light(part)
      const area = plan()?.parts[source]?.area,
        key = settings[part]
      const u = ['wall', 'glass', 'roof'].includes(key!) && canPick(key) ? (run().inputs[key!] as number) : undefined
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
    onSelect: (id: string) => pick(partOf(id))
  }
}
