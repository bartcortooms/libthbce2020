import { prepare, type Conditions, type Network, type State } from './kernel.js'

/** One dry, homogeneous solid layer or a separately established resistance. */
export type Layer =
  | { id: string, thicknessM: number, conductivityWPerMK: number }
  | { id: string, resistanceM2KPerW: number }

export interface PlaneConstruction {
  insideFilmM2KPerW: number
  outsideFilmM2KPerW: number
  layers: readonly Layer[]
  /** No integrated bridges, circulating air or inverted roof rain correction. */
  corrections: 'none'
}

/** Direct U is the finished value at the real inclination, including films. */
export type Construction = { uWPerM2K: number } | PlaneConstruction
export interface EnvelopeWindow {
  id: string
  areaM2: number
  /** Effective assembled U at the current protection state. */
  uWPerM2K: number
}
export interface EnvelopeSurface {
  id: string
  kind: 'wall' | 'roof' | 'floor'
  grossAreaM2: number
  construction: Construction
  windows: readonly EnvelopeWindow[]
}
export interface EnvelopeBridge {
  id: string
  lengthM: number
  psiWPerMK: number
}
export type DailyInertia = 1 | 2 | 3 | 4 | 5 | {
  exchangeAreaRatio: number
  capacityKJPerM2K: number
}
export interface Envelope {
  groupAreaM2: number
  inertia: DailyInertia
  surfaces: readonly EnvelopeSurface[]
  bridges: readonly EnvelopeBridge[]
}

export interface RectangularShell {
  /** Width runs east–west. All dimensions refer to heat loss areas. */
  widthM: number
  depthM: number
  heightM: number
  wall: Construction
  roof: Construction
  /** Exposed underside, e.g. over an open passage. */
  floor: Construction
  windows: readonly (EnvelopeWindow & { facade: 'north' | 'south' | 'east' | 'west' })[]
}

/** Incoming dry air mass and water vapour per kg dry air. All streams are at outdoor temperature. */
export type AirRenewal =
  | { conductanceWK: number }
  | { streams: readonly { massKgPerS: number, humidityKgPerKg: number }[] }

function record(value: unknown, path: string, fields: string[]) {
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    throw new TypeError(path + ' must be a record')
  for (const key of Object.keys(value)) {
    if (!fields.includes(key)) throw new TypeError(path + '.' + key + ' is unsupported')
  }
  for (const key of fields) {
    if (!Object.hasOwn(value, key)) throw new TypeError(path + '.' + key + ' is required')
  }
}

function list<T>(values: readonly T[], path: string) {
  if (!Array.isArray(values)) throw new TypeError(path + ' must be an array')
  for (let i = 0; i < values.length; i++) {
    if (!Object.hasOwn(values, i)) throw new TypeError(path + '[' + i + '] is missing')
  }
  return values as readonly T[]
}

function uniqueId(id: string, seen: Set<string>, path: string) {
  if (typeof id !== 'string' || id.trim().length === 0) throw new TypeError(path + '.id is required')
  if (seen.has(id)) throw new TypeError(path + '.id duplicates ' + id)
  seen.add(id)
  return id
}

function magnitude(n: number, path: string, strictlyPositive = false) {
  if (!Number.isFinite(n) || n < 0 || (strictlyPositive && n === 0))
    throw new RangeError(path + ' must be finite and ' + (strictlyPositive ? 'positive' : 'nonnegative'))
  return n
}

// All callers have already validated the individual magnitudes. Detect
// underflow too, since an exact physical zero can have a different meaning.
function product(x: number, y: number, path: string) {
  return magnitude(x * y, path, x > 0 && y > 0)
}

/** Annexe IV §4.3.1.1.3.1, Table 62. Select the heat flow direction explicitly. */
export function exteriorLayers(direction: 'horizontal' | 'upward' | 'downward',
  layers: readonly Layer[]): PlaneConstruction {
  if (direction !== 'horizontal' && direction !== 'upward' && direction !== 'downward')
    throw new TypeError('Expected horizontal, upward or downward heat flow')
  const inside = { horizontal: 0.13, upward: 0.10, downward: 0.17 }
  return { insideFilmM2KPerW: inside[direction], outsideFilmM2KPerW: 0.04, corrections: 'none', layers }
}

/** Annexe IV §4.3.1.1 and §4.3.1.2.1.1, formulas 225–226 and 237–238. */
function assemble(value: Construction, path: string) {
  if (value && typeof value === 'object' && 'uWPerM2K' in value) {
    record(value, path, ['uWPerM2K'])
    return Object.freeze({ kind: 'declared' as const, uWPerM2K: magnitude(value.uWPerM2K, path + '.uWPerM2K') })
  }
  record(value, path, ['insideFilmM2KPerW', 'outsideFilmM2KPerW', 'layers', 'corrections'])
  if (value.corrections !== 'none') throw new TypeError(path + ' requires a finished U for corrected assemblies')
  const film = (v: number, field: string) => Number(magnitude(v, path + field).toFixed(2))
  const insideFilmM2KPerW = film(value.insideFilmM2KPerW, '.insideFilmM2KPerW')
  const outsideFilmM2KPerW = film(value.outsideFilmM2KPerW, '.outsideFilmM2KPerW')
  const seen = new Set<string>()
  const layers = list(value.layers, path + '.layers').map((layer, i) => {
    const label = path + '.layers[' + i + ']'
    if (layer && typeof layer === 'object' && 'resistanceM2KPerW' in layer) {
      record(layer, label, ['id', 'resistanceM2KPerW'])
      return Object.freeze({ kind: 'declared' as const, id: uniqueId(layer.id, seen, label),
        resistanceM2KPerW: magnitude(layer.resistanceM2KPerW, label + '.resistanceM2KPerW') })
    }
    record(layer, label, ['id', 'thicknessM', 'conductivityWPerMK'])
    const thicknessM = magnitude(layer.thicknessM, label + '.thicknessM', true)
    const conductivityWPerMK = magnitude(layer.conductivityWPerMK, label + '.conductivityWPerMK', true)
    return Object.freeze({ kind: 'solid' as const, id: uniqueId(layer.id, seen, label), thicknessM, conductivityWPerMK,
      resistanceM2KPerW: magnitude(thicknessM / conductivityWPerMK, label + '.resistanceM2KPerW', true) })
  })
  const totalM2KPerW = magnitude(insideFilmM2KPerW + layers.reduce((r, l) => r + l.resistanceM2KPerW, 0)
    + outsideFilmM2KPerW, path + '.totalM2KPerW', true)
  const planeU = magnitude(1 / totalM2KPerW, path + '.planeU', true)
  // Two significant figures apply only to newly produced, final U-values.
  const expression = planeU.toPrecision(2)
  return Object.freeze({ kind: 'layers' as const, insideFilmM2KPerW, outsideFilmM2KPerW,
    layers: Object.freeze(layers), totalM2KPerW, planeU, expression,
    uWPerM2K: magnitude(Number(expression), path + '.uWPerM2K', true) })
}

/** Create six exterior faces. Windows are subtracted once at compilation. */
export function rectangularSurfaces(input: RectangularShell): EnvelopeSurface[] {
  record(input, 'rectangle', ['widthM', 'depthM', 'heightM', 'wall', 'roof', 'floor', 'windows'])
  const width = magnitude(input.widthM, 'widthM', true)
  const depth = magnitude(input.depthM, 'depthM', true)
  const height = magnitude(input.heightM, 'heightM', true)
  const bays: Record<'north' | 'south' | 'east' | 'west', EnvelopeWindow[]> = {
    north: [], south: [], east: [], west: []
  }
  for (const [i, window] of list(input.windows, 'rectangle.windows').entries()) {
    record(window, 'rectangle.windows[' + i + ']', ['facade', 'id', 'areaM2', 'uWPerM2K'])
    const { facade, id, areaM2, uWPerM2K } = window
    if (typeof facade !== 'string' || !Object.hasOwn(bays, facade))
      throw new TypeError('rectangle.windows[' + i + '].facade must identify a wall')
    bays[facade].push({ id, areaM2, uWPerM2K })
  }
  const wall = (id: keyof typeof bays, length: number): EnvelopeSurface => ({
    id, kind: 'wall', grossAreaM2: product(length, height, id + ' area'),
    construction: input.wall, windows: bays[id],
  })
  const area = product(width, depth, 'footprint')
  return [wall('north', width), wall('east', depth), wall('south', width), wall('west', depth),
    { id: 'roof', kind: 'roof', grossAreaM2: area, construction: input.roof, windows: [] },
    { id: 'floor', kind: 'floor', grossAreaM2: area, construction: input.floor, windows: [] }]
}

function dailyInertia(input: DailyInertia) {
  // Annexe III §5.21.3.3, Table 53. Area ratio, then kJ/(m² K).
  const classes = { 1: [2.5, 80], 2: [2.5, 110], 3: [2.5, 165], 4: [3, 260], 5: [3.5, 370] } as const
  if (typeof input === 'number') {
    if (!Object.hasOwn(classes, input)) throw new RangeError('inertia must be class 1–5 or a declared pair')
    const [exchangeAreaRatio, capacityKJPerM2K] = classes[input]
    return { exchangeAreaRatio, capacityKJPerM2K }
  }
  record(input, 'inertia', ['exchangeAreaRatio', 'capacityKJPerM2K'])
  return { exchangeAreaRatio: magnitude(input.exchangeAreaRatio, 'inertia.exchangeAreaRatio', true),
    capacityKJPerM2K: magnitude(input.capacityKJPerM2K, 'inertia.capacityKJPerM2K') }
}

function renewal(input: AirRenewal) {
  if (input && typeof input === 'object' && 'conductanceWK' in input) {
    record(input, 'air', ['conductanceWK'])
    return Object.freeze({ kind: 'declared' as const, conductanceWK: magnitude(input.conductanceWK, 'air.conductanceWK') })
  }
  record(input, 'air', ['streams'])
  // Annexe III Table 52, Eqs 333–335. Sum capacities without dividing by
  // total flow, including the no-flow case. No recovery factor is applied.
  const streams = list(input.streams, 'air.streams').map((stream, i) => {
    const path = 'air.streams[' + i + ']'
    record(stream, path, ['massKgPerS', 'humidityKgPerKg'])
    const massKgPerS = magnitude(stream.massKgPerS, path + '.massKgPerS')
    const humidityKgPerKg = magnitude(stream.humidityKgPerKg, path + '.humidityKgPerKg')
    const conductanceWK = product(massKgPerS, 1006 + 1830 * humidityKgPerKg, path + '.conductanceWK')
    return Object.freeze({ massKgPerS, humidityKgPerKg, conductanceWK })
  })
  return Object.freeze({ kind: 'streams' as const, streams: Object.freeze(streams),
    conductanceWK: magnitude(streams.reduce((sum, s) => sum + s.conductanceWK, 0), 'air.conductanceWK') })
}

/**
 * Compile the exterior transmission and daily inertia of one group. Every
 * face, window and bridge sees the same outdoors (b_therm = 1). The caller
 * supplies net node gains independently of the envelope transmission.
 */
export function compileEnvelope(input: Envelope) {
  record(input, 'envelope', ['groupAreaM2', 'inertia', 'surfaces', 'bridges'])
  const groupAreaM2 = magnitude(input.groupAreaM2, 'groupAreaM2', true)
  const seen = new Set<string>()
  const windows: Readonly<EnvelopeWindow & { surfaceId: string, conductanceWK: number }>[] = []
  const surfaces = list(input.surfaces, 'surfaces').map((surface, i) => {
    const path = 'surfaces[' + i + ']'
    record(surface, path, ['id', 'kind', 'grossAreaM2', 'construction', 'windows'])
    const id = uniqueId(surface.id, seen, path)
    const kind = surface.kind
    if (kind !== 'wall' && kind !== 'roof' && kind !== 'floor') throw new TypeError(path + '.kind is unsupported')
    const grossAreaM2 = magnitude(surface.grossAreaM2, path + '.grossAreaM2', true)
    let windowAreaM2 = 0
    for (const [j, bay] of list(surface.windows, path + '.windows').entries()) {
      const label = path + '.windows[' + j + ']'
      record(bay, label, ['id', 'areaM2', 'uWPerM2K'])
      const areaM2 = magnitude(bay.areaM2, label + '.areaM2', true)
      const uWPerM2K = magnitude(bay.uWPerM2K, label + '.uWPerM2K')
      windowAreaM2 += areaM2
      // Annexe III Eqs 210, 257. Unprotected or already blended U.
      windows.push(Object.freeze({ id: uniqueId(bay.id, seen, label), surfaceId: id, areaM2, uWPerM2K,
        conductanceWK: product(areaM2, uWPerM2K, label + '.conductanceWK') }))
    }
    const netAreaM2 = magnitude(grossAreaM2 - windowAreaM2, path + '.netAreaM2 after subtracting windows')
    const assembly = assemble(surface.construction, path + '.construction')
    const { uWPerM2K } = assembly
    // Annexe III Eq 295. A fully glazed face contributes no opaque term.
    return Object.freeze({ id, kind, grossAreaM2, windowAreaM2, netAreaM2, assembly, uWPerM2K,
      conductanceWK: product(netAreaM2, uWPerM2K, path + '.conductanceWK') })
  })
  if (!surfaces.length) throw new TypeError('surfaces requires at least one exterior face')
  const bridges = list(input.bridges, 'bridges').map((bridge, i) => {
    const path = 'bridges[' + i + ']'
    record(bridge, path, ['id', 'lengthM', 'psiWPerMK'])
    const id = uniqueId(bridge.id, seen, path)
    const lengthM = magnitude(bridge.lengthM, path + '.lengthM', true)
    const psiWPerMK = magnitude(bridge.psiWPerMK, path + '.psiWPerMK')
    // Annexe III Eqs 304 and 307. Junctions are separate from integrated bridges.
    return Object.freeze({ id, lengthM, psiWPerMK, conductanceWK: product(lengthM, psiWPerMK, path + '.conductanceWK') })
  })
  const total = (rows: readonly {conductanceWK: number}[]) =>
    magnitude(rows.reduce((sum, item) => sum + item.conductanceWK, 0), 'total conductance')
  const opaqueWK = total(surfaces)
  const bridgesWK = total(bridges)
  const windowsWK = total(windows)
  const windowAreaM2 = magnitude(windows.reduce((sum, w) => sum + w.areaM2, 0), 'window area')
  const heavyWK = magnitude(opaqueWK + bridgesWK, 'opaque and linear transmission')
  const transmissionWK = magnitude(heavyWK + windowsWK, 'envelope transmission')

  // Annexe III §§5.21.3.2–4, Eqs 311–313, 317, 320, 323–326.
  const { exchangeAreaRatio, capacityKJPerM2K } = dailyInertia(input.inertia)
  const exchangeAreaM2 = product(groupAreaM2, exchangeAreaRatio, 'daily mass exchange area')
  const totalInternalAreaM2 = product(4.5, groupAreaM2, 'internal area')
  const capacityJK = product(product(groupAreaM2, capacityKJPerM2K, 'capacity in kJ/K'), 1000, 'capacity in J/K')
  const hci = 2.5, his = hci + 1.2 * 5.5
  const airSurfaceWK = magnitude(totalInternalAreaM2 / (1 / hci - 1 / his), 'air–surface conductance', true)
  const surfaceMassWK = product(his, exchangeAreaM2, 'surface–mass conductance')

  // Annexe III Eqs 339–341. Exterior and interior mass resistances are in
  // series. Zero transmission has a finite limit, equal coefficients do not.
  if (surfaceMassWK === heavyWK) throw new RangeError('Eq 339 is singular when HTH equals Hgmqs')
  if (surfaceMassWK < heavyWK) throw new RangeError('HTH > Hgmqs requires a signed network outside this experiment')
  const opaqueSourceMultiplier = magnitude(surfaceMassWK / (surfaceMassWK - heavyWK), 'Eq 344 multiplier', true)
  const massOutsideWK = product(heavyWK, opaqueSourceMultiplier, 'mass–outside conductance')
  const report = Object.freeze({ surfaces: Object.freeze(surfaces), windows: Object.freeze(windows),
    bridges: Object.freeze(bridges), opaqueWK, windowsWK, bridgesWK, transmissionWK,
    windowAreaM2, totalInternalAreaM2, exchangeAreaM2, groupAreaM2, exchangeAreaRatio,
    capacityKJPerM2K, opaqueSourceMultiplier, airSurfaceWK, surfaceMassWK, massOutsideWK, capacityJK })

  function at(renewalInput: AirRenewal) {
    const air = renewal(renewalInput)
    const model: Readonly<Network> = Object.freeze({ airOutsideWK: air.conductanceWK, surfaceOutsideWK: windowsWK,
      massOutsideWK, airSurfaceWK, surfaceMassWK, capacityJK })
    const prepared = prepare(model)
    function explain(state: State, conditions: Conditions) {
      const hour = prepared.explain(state, conditions)
      // Allocate each exterior leg in proportion to its parallel branches.
      // These are group-model fluxes, not individual physical wall temperatures.
      const share = (rows: readonly {id: string, conductanceWK: number}[], sum: number, watts: number) =>
        rows.map(item => ({ id: item.id, outsideW: sum === 0 ? 0 : (item.conductanceWK / sum) * watts }))
      return { ...hour, air, transmission: [
        ...share(surfaces, heavyWK, hour.flows.massOutsideW),
        ...share(bridges, heavyWK, hour.flows.massOutsideW),
        ...share(windows, windowsWK, hour.flows.surfaceOutsideW)
      ] }
    }
    return Object.freeze({ ...prepared, model, air, explain })
  }
  return Object.freeze({ report, at })
}
