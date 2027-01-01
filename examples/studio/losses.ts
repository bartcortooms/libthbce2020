// What each part of the house loses: the lines of the heat budget behind every part that can be drawn, and its area.
import { tonesOf } from './colours.ts'
import { inspectDrawing, isShaped, measureJunctions, measureShape } from '../../dist/index.js'
import { monthsIn, over, tally } from './budget.ts'
import { measure } from './house-measures.ts'
import { massing } from './model.ts'
import { describedBy } from './own.ts'
import { describedMassing } from './own-massing.ts'
import { isRange } from './tools.ts'
import type { BioclimaticDeclaration, Drawing, HeatBudgetLine, ShapedHouse } from '../../dist/index.js'
import type { Part, Path } from './budget.ts'
import type { Massing, Seam, Seams } from './model.ts'
import { isDeclaration, isDescribed } from './house-kind.ts'
import type { NeedRun, Run } from './types.ts'

/** Signed kWh by path. */
export type Balance = Partial<Record<string, number>>
/** What the drawing of a house needs: its shape when it has one, and the budget lines and area behind each part. */
export interface Plan {
  shape?: Massing
  parts: Record<string, { list: HeatBudgetLine[]; area: number }>
}

/** The ways heat leaves through the building or with its air. */
export const losses: readonly Path[] = ['air', 'walls', 'roof', 'floor', 'windows', 'bridges']
/** The loss that takes the most heat, among signed kWh by path. */
export const mostOf = (values: Balance) =>
  losses.reduce<Path | undefined>(
    (most, id) => (-(values[id] ?? 0) > Math.max(0, most ? -(values[most] ?? 0) : 0) ? id : most),
    undefined
  )
/** Whether windows can be open for cooling in this part of the year: in the months of heating they are not. */
export const opensIn = (part: Part) => isRange(part) || part.some(month => !monthsIn('winter').includes(month))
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
export function planOf(run: NeedRun) {
  if (!plans.has(run)) plans.set(run, readPlan(run))
  return plans.get(run)
}
/** The parts of a study that have an area in its file. */
const studyParts = ['walls', 'windows', 'roof', 'floor'] as const
/** A study has surfaces and no shape. Each part has all its surface, and the lines that its flow adds up. */
export function readStudy(run: NeedRun): Plan | undefined {
  const { walls, windows, roofs, floors } = (run.house as BioclimaticDeclaration).building?.envelope ?? {},
    surfaces = { walls, windows, roof: roofs, floor: floors }
  if (!walls) return
  const parts: Plan['parts'] = {},
    paths = tally(run.report.heatBudget, monthsIn('year'))
  for (const id of studyParts) {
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
const named = [
  ...([
    'wallFloor',
    'wallRoof',
    'intermediateFloor',
    'outsideCorner',
    'insideCorner',
    'ridge',
    'lowerWallRoof'
  ] as const),
  ...(['roofStep', 'garageEdge', 'garageCeilingEdge', 'sunspaceEdge'] as const),
  ...(['partyWallCorner', 'partyWallRecess', 'partyWallStep'] as const)
]
/** How wide a strip of window loses as much as each junction: ψ over the mean Uw of the house, by area. */
function seamsOf({ shape, envelope }: ShapedHouse): Seams {
  const { windowTypes, junctions } = envelope,
    bays = shape.levels
      .flatMap(({ openings }) => openings)
      .map(({ typeId, widthM, heightM }) => ({
        u: windowTypes[typeId]?.uValue,
        area: widthM * heightM
      })),
    area = bays.reduce((sum, bay) => sum + bay.area, 0),
    mean = bays.reduce((sum, bay) => sum + (bay.u ?? NaN) * bay.area, 0) / area
  if (!(mean > 0)) return {}
  const { garage, sunspace, levels } = shape,
    below = (heightM: number | undefined) => heightM !== undefined && heightM < levels[0].heightM - 1e-6,
    psi: Partial<Record<Seam, number | undefined>> = {
      ...Object.fromEntries(named.map(kind => [kind, junctions[kind]?.psiValue])),
      garageTop: below(garage?.heightM) ? junctions.garageEdge?.psiValue : undefined,
      sunspaceTop: below(sunspace?.heightM) ? junctions.sunspaceEdge?.psiValue : undefined
    }
  return Object.fromEntries(Object.entries(psi).flatMap(([kind, value]) => (value ? [[kind, value / mean]] : [])))
}
/** The ψ and the length of each junction, for the words beside it. The top of a garage goes with its other edges. */
function edgesOf(house: ShapedHouse): NonNullable<Massing['edges']> {
  const edges = Object.fromEntries(
    measureJunctions(house).map(({ kind, psiValue, lengthM }) => [kind, { psi: psiValue, lengthM }])
  )
  return { ...edges, garageTop: edges.garageEdge, sunspaceTop: edges.sunspaceEdge }
}
function readPlan(run: NeedRun): Plan | undefined {
  const own = isDescribed(run.inputs) ? describedBy(run.inputs) : undefined,
    shape = own ? describedMassing(own) : massing(run.house)
  if (!shape) return readStudy(run)
  // The controls say so of every house but a declaration of the visitor.
  if (!isDeclaration(run.inputs)) {
    if (run.inputs.shutters) shape.shutters = true
    Object.assign(shape, tonesOf(run.inputs))
  }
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
    shape.seams = seamsOf(run.house)
    shape.edges = edgesOf(run.house)
    const { footprintM2, roofM2, roofWindowsM2 = 0, walls, step, overGarage } = measureShape(run.house.shape),
      covered = ['-lower-roof', '-lower-ceiling'],
      isLower = ({ componentId }: HeatBudgetLine) => covered.some(tail => componentId?.endsWith(tail))
    shape.faces.forEach((side, edge) => {
      // One wall for the storeys on a side.
      const own = walls.filter(({ sideId }) => sideId === side),
        // Behind a garage or a lower attic, or in the ground, it is a part of its own.
        names = own.flatMap(({ level }) =>
          ['', '-sunspace', '-unheated-garage', '-unheated-lower-attic', '-in-ground'].map(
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
    if (step?.lowerRoofM2) put('roof:low', lines('roof').filter(isLower), step.lowerRoofM2)
    // The floor above a garage counts with the slab: the picture shows one floor of the house.
    put('floor', lines('floor'), footprintM2 + (overGarage?.floorM2 ?? 0))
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
  id.startsWith('bridge')
    ? 'bridges'
    : id.startsWith('wall')
      ? 'walls'
      : id.startsWith('window')
        ? 'windows'
        : id.startsWith('roof')
          ? 'roof'
          : 'floor'
export const sourceOf = (values: Record<string, number>, id: string) =>
  id in values
    ? id
    : id.startsWith('window')
      ? 'window'
      : id.startsWith('roof:low')
        ? 'roof:low'
        : id.startsWith('roof')
          ? 'roof'
          : id
