// AMB-150, AMB-151, AMB-152, AMB-153 and AMB-154. What lets part of the sun through in front of a window: the cover of a pergola above it, and slats that do not
// move before it. The rules (Annexe IV §3.3.2.3 and §3.3.3.2) turn each into factors for the whole year. A solid cover is an overhang.
import type { HouseShape, ShapeOpening, ShapePoint, ShapeWindowType } from './any-shape.js'
import { weatherFor, type Climate } from './climate.js'
import type { StudyDeclaration } from './house.js'
import { HouseInputError, invalid, requireKeys } from './input.js'
import {
  fixedSlatsLightFactors, fixedSlatsSolarFactors, projectingShadeLightFactors, projectingShadeSolarFactors,
  type FixedShadeFactors, type FixedSlats, type ShadeConditions
} from './method/core/solar/fixed-shade-factors.js'
import { garageOn } from './shape-step.js'
import type { SunspaceSurfaces } from './shape-sunspace.js'

/** What a cover or the leaves on it let through, from a test or a calculation by the standards that the rules name (NF EN 14500). */
export interface ShapeTransmission {
  /** The share of the sun, and of the light, that passes: through the holes and through the material itself. From 0 to 1. */
  solarTransmission: number
  lightTransmission: number
  /** The share that is holes. 0 for glass or a closed sheet, and never above the transmissions. */
  openness: number
  source: string
}
export type ShapePergolaCover =
  /** A roof that lets nothing through. It counts as an overhang (AMB-103). */
  | { kind: 'SOLID' }
  /** A cloth that stays out, glass or a plastic sheet. */
  | { kind: 'SHEET' } & ShapeTransmission
  /** Slats or battens overhead, with what they let through as a whole. */
  | { kind: 'SLATS' } & ShapeTransmission
  /** Climbing plants. The method has no seasons for a near shade, so say how they count: with their leaves in every month of the year, or not at all. */
  | { kind: 'PLANTS', counts: 'ALWAYS_IN_LEAF' } & ShapeTransmission
  | { kind: 'PLANTS', counts: 'NOT_AT_ALL' }

/** AMB-150. A pergola, or a sunshade that stands out from the wall, with a flat cover that does not move. */
export interface ShapePergola {
  id: string
  /** The side it stands on, and its place along that side, as for an opening. It may go past the ends of the side. */
  sideId: string
  /** The place of its level in `levels`: 0 is the ground floor. It gives shade to the windows of that level only. */
  level: number
  startM: number
  widthM: number
  /** From the outer face of the wall. At 0 there is no pergola. */
  depthM: number
  /** The underside of its cover, above the inside of the floor of its level. */
  heightM: number
  cover: ShapePergolaCover
}

/** What slats let through by themselves: with the sun at 0, 15, 30, 45, 60 and 75° across them, of the sky, and of the light from the ground. */
export interface ShapeSlatTransmission { direct: number[], sky: number, ground: number }
/** AMB-153. Horizontal slats before the whole window, parallel to it, that do not move. */
export type ShapeFixedSlats =
  /** Those of Figures 115 and 124: 15 cm wide, 1 cm thick, 30 cm apart, at 45°, reflecting 0.4, or others of the same proportions. The rules print their results. */
  | { kind: 'TYPICAL' }
  /** Others, calculated by Annex A of XP P50-777. The rules average them over a year of sun at Tours, so `compileShape` then needs `slatsYear`. */
  | { kind: 'CALCULATED', widthM: number, thicknessM: number, solar: ShapeSlatTransmission, light: ShapeSlatTransmission, source: string }

/** Where a pergola stands, to draw it, and the windows of its level under it. */
export interface PergolaSurfaces {
  id: string
  /** The outline of its cover, in the coordinates of the house. The first corner is on the wall at `startM`. */
  corners: ShapePoint[]
  /** The underside of the cover, above the inside of the ground floor. */
  heightM: number
  windowIds: string[]
}

export interface ShapeOptions {
  /** Only for slats of the kind `CALCULATED`: the Th-BC year of zone H2b (Tours), wherever the house stands. */
  slatsYear?: Climate
}

type Window = StudyDeclaration['building']['envelope']['windows'][number]
type Note = { source: string, description: string }
/** The product behind the shade: how deep its glass lies in the wall, and its light. */
interface Product { tlw: number, glazingToExteriorPlaneM: number }

const hair = 1e-9
const finite = (value: unknown, least: number): value is number => typeof value === 'number' && Number.isFinite(value) && value >= least
const inUnit = (value: unknown): value is number => finite(value, 0) && value <= 1
const refuse = (path: string, message: string): never => { throw new HouseInputError([{ code: 'UNSUPPORTED_TOPOLOGY', path, message }]) }
const shades = ({ depthM, cover }: ShapePergola) => depthM > 0 && !(cover.kind === 'PLANTS' && cover.counts === 'NOT_AT_ALL')
const lets = ['solarTransmission', 'lightTransmission', 'openness', 'source']

function checkTransmission(cover: ShapeTransmission, path: string) {
  for (const key of ['solarTransmission', 'lightTransmission', 'openness'] as const) if (!inUnit(cover[key])) invalid(path + '.' + key, 'Declare a share from 0 to 1.')
  if (cover.openness > Math.min(cover.solarTransmission, cover.lightTransmission)) {
    invalid(path + '.openness', 'What falls on a hole passes, so the openness is no larger than either transmission.')
  }
  if (typeof cover.source !== 'string' || !cover.source.trim()) invalid(path + '.source', 'Say where the transmissions come from.')
}

function checkCover(cover: ShapePergolaCover, path: string) {
  switch (cover?.kind as string | undefined) {
    case 'SOLID': return requireKeys(cover, ['kind'], path)
    case 'SHEET': case 'SLATS':
      requireKeys(cover, ['kind', ...lets], path)
      return checkTransmission(cover as ShapeTransmission, path)
    case 'PLANTS': {
      const { counts } = cover as { counts?: unknown }
      if (counts === 'NOT_AT_ALL') return requireKeys(cover, ['kind', 'counts'], path)
      if (counts !== 'ALWAYS_IN_LEAF') {
        return invalid(path + '.counts', 'Say how the plants count: ALWAYS_IN_LEAF, in winter too, or NOT_AT_ALL. The method has no seasons for a shade near the window.')
      }
      requireKeys(cover, ['kind', 'counts', ...lets], path)
      return checkTransmission(cover as ShapeTransmission, path)
    }
    case 'AWNING':
      return refuse(path + '.kind', 'An awning that rolls out is not calculated: the rules do not cover movable protections that stand out from the wall (Annexe IV, p. 66). A cloth that stays out all year is a SHEET.')
    default: return invalid(path + '.kind', 'Choose SOLID, SHEET, SLATS or PLANTS.')
  }
}

/** The outline and the sides of a level. */
const planAt = (shape: HouseShape, level: number) => {
  const { outline, sides } = shape.levels[level]!
  return outline && sides ? { outline, sides } : shape
}

function checkPergola(pergola: ShapePergola, shape: HouseShape, path: string) {
  requireKeys(pergola, ['id', 'sideId', 'level', 'startM', 'widthM', 'depthM', 'heightM', 'cover'], path)
  if (!Number.isInteger(pergola.level) || !shape.levels[pergola.level]) invalid(path + '.level', 'Name a level of the house: 0 is the ground floor.')
  const side = planAt(shape, pergola.level).sides.find(({ id }) => id === pergola.sideId)
  if (!side) return invalid(path + '.sideId', 'Name a side of that level.')
  if (side.beyond === 'HEATED_NEIGHBOUR' && !side.neighbour) invalid(path + '.sideId', 'Side ' + side.id + ' is a party wall, so it has no pergola.')
  if (!Number.isFinite(pergola.startM)) invalid(path + '.startM', 'Declare where the pergola begins on its side, in metres.')
  for (const key of ['widthM', 'heightM'] as const) if (!finite(pergola[key], 1e-6)) invalid(path + '.' + key, 'Declare a positive value in metres.')
  if (!finite(pergola.depthM, 0)) invalid(path + '.depthM', 'Declare how far it stands out from the wall in metres, 0 or more.')
  checkCover(pergola.cover, path + '.cover')
}

/** The pergolas on their own, before anything of the house is measured. */
export function checkPergolas(shape: HouseShape) {
  const { pergolas } = shape, path = 'shape.pergolas'
  if (pergolas === undefined) return
  if (!Array.isArray(pergolas)) return invalid(path, 'List the pergolas, or leave this out.')
  for (const [i, pergola] of pergolas.entries()) {
    const at = path + '[' + i + ']', { id } = pergola
    if (typeof id !== 'string' || !id || pergolas.findIndex(other => other.id === id) !== i) invalid(at + '.id', 'Give each pergola its own id.')
    checkPergola(pergola, shape, at)
  }
}

export function checkFixedSlats(slats: ShapeFixedSlats, path: string) {
  if (slats?.kind === 'TYPICAL') return requireKeys(slats, ['kind'], path)
  if (slats?.kind !== 'CALCULATED') return invalid(path + '.kind', 'Choose TYPICAL or CALCULATED.')
  requireKeys(slats, ['kind', 'widthM', 'thicknessM', 'solar', 'light', 'source'], path)
  if (!finite(slats.widthM, 1e-6)) invalid(path + '.widthM', 'Declare a positive width in metres.')
  if (!finite(slats.thicknessM, 0)) invalid(path + '.thicknessM', 'Declare a thickness in metres.')
  if (slats.thicknessM >= 0.1 * slats.widthM) refuse(path + '.thicknessM', 'The rules are for slats thinner than a tenth of their width (Annexe IV, p. 209).')
  if (typeof slats.source !== 'string' || !slats.source.trim()) invalid(path + '.source', 'Say where the transmissions come from.')
  for (const kind of ['solar', 'light'] as const) {
    const of = slats[kind]
    if (!of || typeof of !== 'object') invalid(path + '.' + kind, 'Declare what the slats let through.')
    requireKeys(of, ['direct', 'sky', 'ground'], path + '.' + kind)
    if (!Array.isArray(of.direct) || of.direct.length !== 6 || ![...of.direct, of.sky, of.ground].every(inUnit)) {
      invalid(path + '.' + kind, 'Declare six direct shares, for the sun at 0, 15, 30, 45, 60 and 75°, one for the sky and one for the ground, from 0 to 1.')
    }
  }
}

/** The windows of its level under a pergola. One that gives shade covers a window as a whole, or not at all. */
function windowsUnder(pergola: ShapePergola, shape: HouseShape): string[] {
  const { sideId, level, startM, widthM, heightM } = pergola
  return shape.levels[level]!.openings.flatMap((opening, k) => {
    const endM = opening.startM + opening.widthM
    if (opening.sideId !== sideId || opening.sillM >= heightM - hair || opening.startM >= startM + widthM - hair || endM <= startM + hair) return []
    const at = 'shape.levels[' + level + '].openings[' + k + ']'
    if (shades(pergola) && (opening.startM < startM - hair || endM > startM + widthM + hair)) {
      refuse(at, 'Opening ' + opening.id + ' lies only partly under pergola ' + pergola.id + '. The method has no rule for that: declare the two parts as two openings.')
    }
    if (shades(pergola) && opening.sillM + opening.heightM > heightM + hair) {
      refuse(at, 'Opening ' + opening.id + ' reaches above the cover of pergola ' + pergola.id + '. The method has no rule for that.')
    }
    return [opening.id]
  })
}

/** Where the pergolas stand and what is under them. A pergola of depth 0 is not there. */
export function pergolasOf(shape: HouseShape, behind?: SunspaceSurfaces): { pergolas?: PergolaSurfaces[] } {
  const { sunspace, levels } = shape, standing = (shape.pergolas ?? []).filter(({ depthM }) => depthM > 0)
  for (const [k, { id, fixedSlats }] of levels[0].openings.entries()) if (fixedSlats && behind?.windowIds.includes(id)) {
    refuse('shape.levels[0].openings[' + k + '].fixedSlats', 'Window ' + id + ' lies behind the sunspace. Slats between the two are not calculated.')
  }
  if (!standing.length) return {}
  const taken = new Map<string, string>()
  const pergolas = standing.map(pergola => {
    const { id, sideId, level, startM, widthM, depthM, heightM } = pergola, { outline, sides } = planAt(shape, level), path = 'shape.pergolas'
    if (sunspace && shades(pergola) && level === 0 && sunspace.sideId === sideId && sunspace.startM < startM + widthM - hair && startM < sunspace.startM + sunspace.widthM - hair) {
      refuse(path, 'Pergola ' + id + ' stands over the sunspace. The method has no rule for that.')
    }
    const windowIds = windowsUnder(pergola, shape)
    for (const windowId of shades(pergola) ? windowIds : []) {
      if (taken.has(windowId)) refuse(path, 'Window ' + windowId + ' lies under ' + taken.get(windowId) + ' and ' + id + '. The method has one shade above each window.')
      taken.set(windowId, id)
    }
    const below = level === 0 ? 0 : levels[0].heightM + (shape.intermediateFloorM ?? 0)
    return { id, corners: garageOn(outline, sides.findIndex(side => side.id === sideId), startM, widthM, depthM), heightM: below + heightM, windowIds }
  })
  return { pergolas }
}

/** The pergola above a window: one that gives shade, or plants that count as none. */
export function pergolaAbove(shape: HouseShape, measured: readonly PergolaSurfaces[] = [], windowId: string): ShapePergola | undefined {
  const above = (shape.pergolas ?? []).filter(({ id }) => measured.some(item => item.id === id && item.windowIds.includes(windowId)))
  return above.find(shades) ?? above[0]
}

/** AMB-150. A solid cover above a window is its overhang. */
export function underSolid(opening: ShapeOpening, pergola: ShapePergola | undefined): ShapeOpening {
  if (pergola?.cover.kind !== 'SOLID') return opening
  if (opening.overhang && opening.overhang.depthM > 0) {
    refuse('shape.levels', 'Window ' + opening.id + ' has an overhang and lies under the solid cover of pergola ' + pergola.id + '. The method has one shade for each edge: leave out one of them.')
  }
  return { ...opening, overhang: { depthM: pergola.depthM, aboveM: Math.max(0, pergola.heightM - opening.sillM - opening.heightM) } }
}

/** Each hour of the Tours year with its sun, in W/m² and in lux. */
function yearOf(climate: Climate | undefined, path: string) {
  if (climate === undefined) return invalid(path, 'These slats need the option slatsYear: the Th-BC year of zone H2b (Tours), wherever the house stands (Annexe IV, p. 210).')
  weatherFor(climate)
  if (climate.location.zone !== 'H2b' || !climate.available.bbio) return invalid(path, 'The year for the slats is the Th-BC year of zone H2b (Tours).')
  const rows = Array.from({ length: 8760 }, (_, hour) => climate.hour('Th-BC', hour)), degrees = 180 / Math.PI
  const as = (key: 'directNormalWm2' | 'directNormalLux') => rows.map((row, i) =>
    ({ hour: i + 1, azimuthDeg: row.solarAzimuthRad * degrees, heightDeg: row.solarElevationRad * degrees, directNormal: row[key] }))
  return { solar: as('directNormalWm2'), light: as('directNormalLux') }
}

/** The factors of a window: for the needs and the energy, for the summer comfort, and for the light. */
interface Shade { c: FixedShadeFactors, e: FixedShadeFactors, light: FixedShadeFactors, notes: Note[] }
interface Setting { widthM: number, heightM: number, azimuthDeg: number, glassDepthM: number, wallThicknessM: number, cooled: boolean }

const metres = (value: number) => value.toFixed(2) + ' m'
const share = (value: number) => String(Number(value.toFixed(4)))

/** AMB-151. What the method does not see of this pergola, for the report. */
function unseen({ cover, heightM, depthM, id }: ShapePergola, opening: ShapeOpening): Note[] {
  if (cover.kind === 'SOLID') return []
  const source = 'AMB-151', gapM = heightM - opening.sillM - opening.heightM, say = (description: string) => ({ source, description })
  if (cover.kind === 'PLANTS' && cover.counts === 'NOT_AT_ALL') return [say('The plants on pergola ' + id + ' count as no shade at all, also in summer, as declared.')]
  const { solarTransmission, lightTransmission } = cover, over = Math.max(solarTransmission, lightTransmission) > 0.2 + hair
  return [
    say('The method gives the shade of pergola ' + id + ' one value for the needs and the energy of the whole year and one for the summer comfort. It does not follow the sun from hour to hour.'),
    say('The method takes no account of the width of pergola ' + id + '. Sun that comes in beside it is not counted.'),
    ...(gapM > hair ? [say('The method takes no account of the ' + metres(gapM) + ' between the window and the cover above it. A cover higher above the window gives less shade than calculated.')] : []),
    ...(over ? [say('The cover lets ' + share(solarTransmission) + ' of the sun and ' + share(lightTransmission) + ' of the light through. The tables end at 0.2, and what is above it counts as 0.2.')] : []),
    ...(depthM > opening.heightM + hair ? [say('The cover is ' + metres(depthM) + ' deep. The tables end at the height of the window, so it counts as ' + metres(opening.heightM) + '.')] : []),
    ...(cover.kind === 'SLATS' ? [say('The slats overhead count as an even cover with one transmission. At some heights of the sun they let more through, at others less.')] : []),
    ...(cover.kind === 'PLANTS' ? [say('The plants count with all their leaves in every month, as declared. If they lose them, the house gets more sun in winter than calculated.')] : [])
  ]
}

function belowCover(pergola: ShapePergola, cover: ShapeTransmission, setting: Setting, opening: ShapeOpening): Shade {
  const bay = { ...setting, inclinationDeg: 90 }, { solarTransmission, lightTransmission, openness } = cover
  const of = (transmission: number) => ({ lengthM: pergola.depthM, angleDeg: 90, transmission, openness })
  const sun = (conditions: ShadeConditions) => projectingShadeSolarFactors(conditions, bay, setting.glassDepthM, of(solarTransmission))
  return { c: sun(setting.cooled ? 'C-clim' : 'C-ch'), e: sun('E'), light: projectingShadeLightFactors(bay, setting.wallThicknessM, of(lightTransmission)),
    notes: unseen(pergola, opening) }
}

function behindSlats(slats: ShapeFixedSlats, setting: Setting, { slatsYear }: ShapeOptions, path: string): Shade {
  const { cooled, glassDepthM, wallThicknessM } = setting, own = slats.kind === 'CALCULATED' ? slats : undefined
  const year = own && yearOf(slatsYear, path)
  const of = (kind: 'solar' | 'light'): FixedSlats => own ? { ...own[kind], widthM: own.widthM, thicknessM: own.thicknessM, year: year![kind] } : 'typical'
  const sun = (conditions: ShadeConditions) => fixedSlatsSolarFactors(conditions, setting, glassDepthM, of('solar'))
  try {
    return { c: sun(cooled ? 'C-clim' : 'C-ch'), e: sun('E'), light: fixedSlatsLightFactors(setting, wallThicknessM, of('light')), notes: [{ source: 'AMB-153', description: own
      ? 'The slats count with their mean over the ' + (slatsYear!.kind === 'synthetic' ? 'synthetic ' : '') + 'year given for Tours, wherever the house stands, rounded to 0.05.'
      : 'The slats count with the results that the rules print for slats 15 cm wide, 30 cm apart and at 45°, rounded to 0.05, wherever the house stands.' }] }
  } catch (error) {
    if (error instanceof RangeError) return invalid(path, error.message, error)
    throw error
  }
}

/** What of a pergola lets a part of the sun through to the windows under it. */
const coverThrough = (pergola: ShapePergola | undefined) =>
  pergola && shades(pergola) && pergola.cover.kind !== 'SOLID' ? pergola.cover as ShapeTransmission : undefined

/** What the window types say of the windows in such a shade. It comes before anything is compiled. */
export function checkShadedTypes(shape: HouseShape, types: Record<string, ShapeWindowType>, measured: readonly PergolaSurfaces[] | undefined) {
  for (const opening of shape.levels.flatMap(({ openings }) => openings)) {
    const type = types[opening.typeId] as { pmType?: string } | undefined
    if (type?.pmType !== 'store_venitien' || (!opening.fixedSlats && !coverThrough(pergolaAbove(shape, measured, opening.id)))) continue
    refuse('envelope.windowTypes.' + opening.typeId + '.pmType', 'Window ' + opening.id + ' has a venetian blind. Its slats need other factors for the sun and for the sky, which are not calculated under a pergola or behind fixed slats.')
  }
}

/** What the pergola above and the slats before a window do to it. Undefined when neither lets a part of the sun through. */
export function fixedShadeOf(opening: ShapeOpening, pergola: ShapePergola | undefined, setting: () => Setting, options: ShapeOptions): Shade | undefined {
  const cover = coverThrough(pergola), { fixedSlats: slats } = opening
  if (!cover && !slats) return undefined
  if (cover && slats) refuse('shape.levels', 'Window ' + opening.id + ' has slats before it and lies under pergola ' + pergola!.id + '. The rules do not say how the two count together.')
  return cover ? belowCover(pergola!, cover, setting(), opening) : behindSlats(slats!, setting(), options, 'shape.levels.openings.' + opening.id + '.fixedSlats')
}

/** AMB-150 and AMB-153. The factors of the product times those of the shade, with and without the shutter (Formulas 173 to 180 and 210 to 213). */
export function shadeWindow(window: Window, { tlw }: Pick<Product, 'tlw'>, { c, e, light }: Shade): Window {
  type Parts = NonNullable<Window['assembledSolarFactors']>
  const scaled = (parts: Parts): Parts => {
    const by = ({ sw1, sw2, sw3 }: NonNullable<Parts['c']>, factor: number) => ({ sw1: sw1 * factor, sw2: sw2 * factor, sw3: sw3 * factor })
    return { ...parts, ...(parts.c ? { c: by(parts.c, c.total) } : {}), ...(parts.e ? { e: by(parts.e, e.total) } : {}) } as Parts
  }
  const { assembledSolarFactors: open, protectedAssembledSolarFactors: closed, protectedLightTransmission: closedLight } = window
  return { ...window, bareLight: { kind: 'declared-integrated', tliSp: tlw * light.total, tlidSp: 0 }, revealNearMask: { kind: 'none' },
    ...(open ? { assembledSolarFactors: scaled(open) } : {}), ...(closed ? { protectedAssembledSolarFactors: scaled(closed) } : {}),
    ...(closedLight ? { protectedLightTransmission: { global: closedLight.global * light.total, diffuse: closedLight.diffuse * light.total } } : {}) } as Window
}

/** The report names the factors and what the method does not see, for each window concerned. */
export function shadeNotes(windowPath: string, componentId: string, pergola: ShapePergola | undefined, opening: ShapeOpening, shade: Shade | undefined): StudyDeclaration['assumptions'] {
  const { fixedSlats } = opening, by = fixedSlats && shade ? 'its fixed slats' : 'pergola ' + pergola?.id
  const from = fixedSlats?.kind === 'CALCULATED' ? fixedSlats.source : pergola && 'source' in pergola.cover ? pergola.cover.source : undefined
  const notes = shade ? [{ source: fixedSlats ? 'AMB-153' : 'AMB-150', description: 'With ' + by + ' the window has the solar factors of its product times ' + share(shade.c.total) +
    ' for the needs and the energy and times ' + share(shade.e.total) + ' for the summer comfort, and its light times ' + share(shade.light.total) + '. The reveal is in these factors.' +
    (from ? ' Transmissions from: ' + from + '.' : '') }, ...shade.notes] : pergola && !shades(pergola) ? unseen(pergola, opening) : []
  return notes.map(note => ({ ...note, inputPath: windowPath + '.assembledSolarFactors', componentId, basis: 'CALLER_ASSUMPTION' }))
}
