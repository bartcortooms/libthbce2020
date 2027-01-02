// From a study that the library has prepared to the list of numbers that `engine/src/flat.rs` reads, in the same order.
import * as lib from './library.js'
import { Refused, refuse } from './refusal.js'
import { nameInEngine, supported } from './rules.js'
import { behindGlass, checkSunspaces, envelopeWithout, sunspacesOf } from './sunspaces.js'
import { timetablesOf, timetablesOfUse } from './timetables.js'

const VERSION = 18
/** The same for a building of flats, of another use, of several groups or of several zones, which `engine/src/flat_building.rs` reads. */
const BUILDING_VERSION = 1
const HOUSE = 1, FLATS = 2, OFFICES = 3, COOLING = 26
/** Heat from an inner surface to the rooms, and m² of inner surfaces for each m² of floor. */
const SURFACE_WM2K = 9.1, INNER_SURFACES = 4.5
export const raw = value => typeof value === 'number' ? value : value?.value ?? Number(value)

/** The prepared building and Bbio declaration of a study of either kind. */
export function preparedBbio(study) {
  const plan = lib.planOf(study)
  const prepared = plan.kind === 'house' ? plan.plan.bbio?.value : plan.prepared
  refuse(!prepared?.building || !prepared.bbio, 'NOT_PREPARED')
  refuse(!study.climate.available.bbio, 'NO_WEATHER')
  return { ...prepared, building: crossedAsEntered(prepared.building, 'bbio', prepared.bbio.comparisonProfile) }
}

/** The building, in which air crosses flats in winter where their study file says so and the profile has the rule for it (AMB-627). */
export function crossedAsEntered(building, indicator, profile) {
  const inFile = ({ infiltrationGeometry }) => infiltrationGeometry?.crossedInFile === true
  if (!building.zones.some(inFile) || !namesOf(indicator, profile).includes('CROSSING_AS_ENTERED')) return building
  return { ...building, zones: building.zones.map(zone => inFile(zone) ? { ...zone, infiltrationGeometry: { ...zone.infiltrationGeometry, winterTraversant: true } } : zone) }
}

/** The ids of the rules that a study asks for in place of the published ones. */
export function rulesOf({ building, bbio }) {
  const ids = rulesOfProfile('bbio', bbio.comparisonProfile, supported)
  return building?.zones.some(({ usage }) => lib.hasRooms(usage)) ? [...withCoolingStart(ids, building), ...rulesOfRooms(building, namesOf('bbio', bbio.comparisonProfile))] : ids
}
/** The engine has the first day of cooling as two rules: one for homes, and one for offices and higher education. The other uses keep the text (AMB-590). Without a `building` the rules are those of homes. */
export const withCoolingStart = (ids, { zones } = { zones: [{}] }) => ids.flatMap(id => id !== 'COOLING_START_THRESHOLD' ? [id]
  : [...(zones.some(({ usage }) => !lib.hasRooms(usage)) ? [id] : []), ...(zones.some(({ usage }) => lib.hasRooms(usage) && lib.isCoolingStartCompared(usage)) ? [id + '_IN_OFFICES_AND_UNIVERSITIES'] : [])])
const has500Lux = ({ usage, groups }) => {
  const old = usage === OFFICES ? groups.filter(({ roomLighting }) => roomLighting.edition !== 'FROM_MAY_2026') : []
  refuse(old.length > 0 && old.length < groups.length, 'RULE', 'offices with rooms of two editions of the text')
  return old.length > 0
}
/**
 * Readings of the library in rooms of other uses than homes, as options of the engine. The last 25 hours of the year stand in no timetable: they are an ordinary week (AMB-480). Homes take the first week of January (AMB-315, `READINGS`).
 * A meeting room of offices needs 500 lx before the edition of May 2026, and closest to official results, and then 50 lx (AMB-363). One rule of `closest` changes the daylight of rooms that it reaches in part (AMB-510). `ids`: the rules of the profile.
 */
export function rulesOfRooms({ zones }, ids) {
  return [...(zones.every(({ usage }) => lib.hasRooms(usage)) ? ['zone-schedules.last-day-of-the-year=ordinary-week-for-every-timetable'] : []),
    // Extra ventilation against heat: the library has it outside homes only (AMB-654, AMB-655).
    ...(zones.some(({ usage }) => lib.hasRooms(usage)) ? ['EXCHANGER_WITHOUT_BYPASS_STAYS_ON', 'DUCTS_LEAK_IN_EXTRA_VENTILATION'].filter(id => ids.includes(id)) : []),
    ...(ids.includes('ROOM_DAYLIGHT_DIVIDED_TWICE') ? ['artificial-lighting-of-other-uses.daylight-of-a-room-that-it-reaches-in-part=by-the-share-of-each-kind-of-room'] : []),
    // The last week of December is half worked in industry: for the setpoints and the air it is a week like another (AMB-670).
    ...(zones.some(({ usage }) => INDUSTRY.includes(usage)) ? ['zone-schedules.half-a-week=whole-week'] : []),
    ...(ids.includes('MEETING_ROOM_AT_500_LUX') || zones.some(has500Lux) ? ['rooms-and-lamps-of-other-uses.meeting-room-in-an-office-building=like-other-meeting-rooms'] : [])]
}
/** The same for DH and Cep alone: in a primary school with a permit from before May 2026 a switch in the rest room counts as in other rooms (AMB-491). */
export const rulesOfLamps = ({ zones }) => zones.some(({ usage, groups }) => usage === 4 && groups.some(({ roomLighting }) => roomLighting.edition === 'BEFORE_MAY_2026'))
  ? ['rooms-and-lamps-of-other-uses.rest-room-of-a-primary-school=like-other-rooms'] : []
export const namesOf = (indicator, profile) => profile === undefined || profile === 'published' ? [] : lib.rulesOfProfile(indicator, profile) ?? []
export function rulesOfProfile(indicator, profile, known) {
  if (profile === undefined || profile === 'published') return []
  const ids = lib.rulesOfProfile(indicator, profile)
  refuse(ids === undefined, 'RULE', String(profile))
  for (const id of ids) refuse(!(id in known), 'RULE', id)
  return ids.filter(id => known[id] === 'engine').map(nameInEngine)
}

// Annexe III counts directions clockwise from the south.
const annex = orientation => orientation === 'H' ? 0 : (lib.orientationToRepositoryAzimuth(orientation) + 180) % 360
// NO_DIRECTION of the engine: a flat window without a direction has no wind sector (AMB-622).
const annexOfWindow = orientation => orientation === 'H' ? 1080 : annex(orientation)

/** Distant obstacles: the height of the horizon in 36 sectors, 0 without one, and the list of trees with their dates. */
export function farMasksOf(azimuthal, where) {
  const fixed = azimuthal.filter(mask => mask.kind === 'permanent'), leaves = azimuthal.filter(mask => mask.kind === 'deciduous')
  refuse(fixed.length + leaves.length !== azimuthal.length, 'NEAR_MASKS', where)
  // The sun has to stand above every horizon, so above the highest in each direction.
  return [...Array.from({ length: 36 }, (_, k) => Math.max(0, ...fixed.map(mask => mask.horizon[k]))), ...list(leaves.map(mask => [mask.vegetationStart, mask.vegetationEnd, ...mask.horizon]))]
}

function masksOf({ reveal, near = [], azimuthal = [], where }) {
  let contour, masks = near
  if (reveal?.kind === 'equivalent-contour-inclusive') {
    masks = [...masks, ...lib.equivalentContourMasks(reveal, where)]
    contour = reveal.reveal
  } else refuse(reveal !== undefined && reveal.kind !== 'none', 'NEAR_MASKS', where)
  if (!masks.length && !contour && !azimuthal.length) return undefined
  // Several on one edge: their factors multiply (Eqs. 23 and 24, p. 51).
  const [lefts, rights, heads] = ['vertical-left', 'vertical-right', 'horizontal-head'].map(kind => masks.filter(mask => mask.kind === kind && mask.depth > 0))
  const single = values => {
    const known = [...new Set(values.filter(value => typeof value === 'number'))]
    refuse(known.length > 1, 'NEAR_MASKS', where)
    return known[0] ?? 0
  }
  const width = single([...[...lefts, ...rights].map(({ width }) => width), contour?.width]), height = single([...heads.map(({ height }) => height), contour?.height])
  const gap = mask => [mask?.depth ?? 0, mask?.clearance ?? 0]
  const [first, ...more] = Array.from({ length: Math.max(1, lefts.length, rights.length, heads.length) }, (_, k) => [lefts, rights, heads].flatMap(of => gap(of[k]))), further = more.length ? 2 : 0
  const horizon = azimuthal.some(({ kind }) => kind === 'permanent') ? 1 : 0, far = farMasksOf(azimuthal, where)
  return [width, height, ...first, contour?.depth ?? 0, further + horizon, ...(horizon ? far : far.slice(36)), ...(further ? list(more) : [])]
}

/** Each set of masks once, by its number from 1. 0 is a surface without any. */
class Masks {
  blocks = []
  known = new Map()
  add(input) {
    const block = masksOf(input)
    if (block === undefined) return 0
    const key = block.join()
    if (!this.known.has(key)) this.known.set(key, this.blocks.push(block))
    return this.known.get(key)
  }
}

/** A wall or roof with plants: the kind 2, the sunlight that it takes while they have leaves, outside the adaptive comfort period and in it, and the two hours between which that is.
 *  Only the DH needs the factor for that period: `check` stops without it, as the library does. */
function plantsOf(unit) {
  const { solar } = unit, { vegetationStart, vegetationEnd } = solar
  // An hour with leaves, whatever the season of this wall.
  const leaves = { ...unit, solar: { ...solar, vegetationStart: 0, vegetationEnd: 2 }, simulationTime: 1 }
  const check = () => raw(lib.calculateDhOpaqueSurfaceSolarGain(leaves, true))
  return { check, numbers: [2, raw(lib.calculateOpaqueSurfaceSolarGain(leaves)), solar.vegetatedSfE === undefined ? 0 : check(), raw(vegetationStart), raw(vegetationEnd)] }
}

/** Sunlight that a wall, roof or floor takes, in m², and what it gives to the sky, in W/K. Undefined where it sees neither.
 *  `summer` is for the DH: not a thermal bridge, and the sunlight it takes in the adaptive comfort period. */
function facetOf(surface, kind, masks) {
  const where = `${kind} ${surface.id}`, authored = surface.opaqueSolar
  const effective = lib.resolveDeclaredEffectiveOpaqueBoundary({ declaredEffectiveBoundary: surface.declaredEffectiveBoundary, opaqueSolar: authored,
    bFactor: surface.bFactor, atticBFactor: surface.atticBFactor, context: where })
  if (effective === undefined && (kind === 'Floor' || authored.exposure === 'NOT_EXPOSED')) return undefined
  const solar = effective ?? authored
  const uKBeta = lib.opaqueUValueAtRealInclination(surface, kind)
  // Both are proportional to what arrives, so one unit gives the whole year.
  const unit = { area: surface.area, uKBeta: surface.uValue, irradiance: 1, solar, simulationTime: 0, context: where }
  const sun = raw(lib.calculateOpaqueSurfaceSolarGain(unit))
  const sky = raw(lib.calculateOpaqueSurfaceColdSkyGain({ area: surface.area, uKBeta, coldSkyFluxDensity: 25, exposure: solar, context: where }))
  const planted = solar.factorSource === 'VEGETATED' ? plantsOf(unit) : undefined
  return { row: [sun, sky, annex(surface.orientation), kind === 'Floor' ? 180 : raw(surface.inclination), 0, ...(planted?.numbers ?? [0]),
    masks.add({ near: solar.nearMasks, azimuthal: solar.azimuthalMasks, where })],
  summer: () => {
    planted?.check()
    return [raw(lib.calculateDhOpaqueSurfaceSolarGain(unit, true))]
  } }
}

function facetsOfBridge(bridge, masks) {
  const where = `Bridge ${bridge.id}`
  const { radiation, sfC, surfaces, bSolar, bSky } = lib.describeThermalBridgeRadiation(bridge)
  const sun = bridge.length * sfC * bSolar, sky = bridge.length * raw(bridge.psiValue) * bSky
  // A bridge of a drawn surface or through the soil has one factor for the whole year.
  const summer = () => ['planarSurface' in radiation || 'throughSoil' in radiation ? sun : bridge.length * radiation.sfE * bSolar]
  if (sun === 0 && sky === 0 && !radiation.sfE) return []
  if (radiation.mode === 'SIMPLIFIED') return [{ row: [sun, 0, 0, 90, 1, 1, 0], summer }]
  const { masks: own, annexAzimuth, inclination } = radiation
  return surfaces.map(() => ({ row: [sun, sky, annexAzimuth, inclination, 0, 1, own === 'NONE' ? 0
    : masks.add({ azimuthal: own.azimuthalMasks, near: own.kind === 'NEAR_AND_AZIMUTHAL' && own.profile === 'VERTICAL' ? own.nearMasks : [], where })], summer }))
}

const PASSAGE = [0, 1, 2, 3, 4]
const NOISE = { BR1: 0, BR2: 1, BR3: 2 }

const six = [0, 1, 2, 3, 4, 5]
/** One position of the slats, as `flat::slatted` of the engine reads it. */
const positionOf = ({ directSolar, diffuseSolar, reflectedSolar, directLight, diffuseLight, reflectedLight }, bSolar) =>
  [...[directSolar, diffuseSolar, reflectedSolar].flatMap(({ sw1, sw2, sw3 }) => [sw1 * bSolar, sw2 * bSolar, sw3 * bSolar]),
    directLight.global, directLight.diffuse, diffuseLight, reflectedLight.global, reflectedLight.diffuse]
/** A Venetian blind at the six heights of the sun. Only direct sunlight and light depend on the height where the slats are fixed. */
function heightsOf(optics, bSolar) {
  if (optics.kind === 'SUN_TRACKING_BAY') return lib.prepareSunTrackingOptics(optics).flatMap(({ light, ...sun }) => positionOf({ ...sun, ...pairsOf(light) }, bSolar))
  const { direct, diffuseSolar, reflectedSolar, diffuseLight, reflectedLight } = lib.prepareManualVenetianOptics(optics)
  return direct.flatMap(({ solar, light }) => positionOf({ directSolar: solar, diffuseSolar, reflectedSolar, directLight: light, diffuseLight, reflectedLight }, bSolar))
}
/** The library keeps the part that stays direct and the part that comes in diffuse. The engine wants all light and the second. */
const pairsOf = ({ tliiApDir, tlidApDir, tldApDif, tliiApRef, tlidApRef }) => ({ directLight: { global: tliiApDir + tlidApDir, diffuse: tlidApDir }, diffuseLight: tldApDif,
  reflectedLight: { global: tliiApRef + tlidApRef, diffuse: tlidApRef } })

/** What differs between the calculations for a Venetian blind: its factors, and whether the window keeps its conductance behind an automatic one. */
export const blindsIn = (indicator, ids = []) => ({ factors: indicator === 'bbio' ? 'manualVenetianOptics' : 'manualVenetianOpticsThC', keepsConductance: ids.includes('BLIND_KEEPS_U_VALUE'), dh: indicator === 'dh' })
function venetianOf(window, { factors, dh }, bSolar, where) {
  refuse(window.inclination !== 90 || !lib.hasVenetianControl(window), 'VENETIAN_BLIND', where)
  const optics = window[factors], { manualVenetianOpticsThD: vertical } = window
  refuse(dh ? vertical === undefined : optics === undefined, 'VENETIAN_BLIND', where)
  refuse(optics?.kind === 'SUN_TRACKING_BAY' && window.gpmControl !== 'auto', 'VENETIAN_BLIND', where)
  return { heights: optics ? heightsOf(optics, bSolar) : six.flatMap(() => Array(14).fill(0)),
    vertical: () => { const { light, ...sun } = lib.prepareManualVenetianThDOptics(vertical); return positionOf({ ...sun, ...pairsOf(light) }, bSolar) } }
}

function shutterOf(window, where) {
  const nothing = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0]
  refuse(window.hasSecondPM === true && window.pmType === undefined, 'SECOND_PROTECTION', where)
  if (window.pmType === undefined) return nothing
  const type = { volet: 1, store_enroulable: 2, store_venitien: 3 }[window.pmType], venetian = type === 3
  refuse(type === undefined, 'SHUTTER', where)
  // 5, 6 and 7 have a screen against glare inside as well.
  const kind = window.hasSecondPM === true ? type + 4 : type
  const outside = window.pmStoreIsExterior === true ? 1 : 0
  if (window.gpmControl === 'manual') return [kind, outside, window.pmMotorized && !venetian ? 1 : 0, ...nothing.slice(3)]
  const { gpmAutoController: limits, gpmClockType: clock, gpmDaySchedule: day } = window
  refuse(window.gpmControl !== 'auto' || !limits || ![0, 1, 2].includes(clock), 'SHUTTER', where)
  // Hours for winter, between seasons and summer.
  const times = clock === 2 ? ['startHour', 'endHour'].flatMap(end => ['winter', 'mid', 'summer'].map(season => day[season][end])) : nothing.slice(5, 11)
  if (venetian) return [kind, outside, 2, 0, clock, ...times, limits.eclimAutoLux, 0, 0, limits.vventlimAutoMs ?? 1e9, 0]
  refuse(![limits.tophLimHighC, limits.tophLimLowC].every(Number.isFinite), 'SHUTTER', where)
  return [kind, outside, 2, window.pmDetecPres ? 1 : 0, clock, ...times, limits.eclimAutoLux, limits.tophLimHighC, limits.tophLimLowC,
    limits.vventlimAutoMs ?? 1e9, limits.temperaturesAssumed ? 1 : 0]
}

/** Who opens a window: people, or a control that people can overrule, by its default settings or by its own for each season. */
function openerOf(window, noise, automatic = []) {
  const control = automatic.find(item => item === window.id || item.id === window.id)
  if (control === undefined) return [noise]
  if (typeof control === 'string') return [3 + noise]
  const settings = ({ openAtC, opensAboveC, shutsBelowC, shutAtC, outdoorShutAtC, outdoorOpenAtC, outdoorColderByK }) => [openAtC, opensAboveC, shutsBelowC, shutAtC, outdoorShutAtC, outdoorOpenAtC, outdoorColderByK]
  return [9 + noise, ...[control.coolingSeason, control.betweenSeasons, control.heatingSeason, control.heatingSeason].flatMap(settings)]
}

function windowOf(window, { masks, noise, opens: allowed, automatic, blinds }) {
  const where = `Window ${window.id}`
  refuse(window.buffered === true || window.nonSolarizedBuffer !== undefined, 'BUFFER_WINDOW', where)
  refuse(![undefined, 'window', 'door'].includes(window.type), 'UNKNOWN_FIELD', where + ' ' + window.type)
  const { baySolar, assembledSolarFactors, protectedAssembledSolarFactors, protectedLightTransmission: covered } = window
  refuse(baySolar?.exposure !== 'EXTERIOR_AIR', 'BUFFER_WINDOW', where)
  const light = lib.resolveWindowBareLightTransmissions({ source: window.bareLight, orientation: window.orientation, inclination: window.inclination,
    revealNearMask: window.revealNearMask, nearMasks: baySolar.nearMasks })
  const factors = (solar, tli, tlid, when = 'c') => ['sw1', 'sw2', 'sw3'].map(way => solar[when]?.[way] * baySolar.bSolar).concat(tli, tlid)
  const slats = window.pmType === 'store_venitien' ? venetianOf(window, blinds, baySolar.bSolar, where) : undefined
  const both = when => {
    const bare = factors(assembledSolarFactors, light.tliSp, light.tlidSp, when)
    return [...bare, ...(slats ? [0, 0, 0, 0, 0] : covers ? factors(protectedAssembledSolarFactors, covered.global, covered.diffuse, when) : bare)]
  }
  // A door has no noise class, because nobody airs a room with it.
  const opens = window.type === 'door' || allowed?.includes(window.id) === false ? 0 : window.aouvMaxFraction, exposed = NOISE[noise.get(window)]
  refuse(opens !== 0 && exposed === undefined, 'INCOMPLETE', where + ' noise')
  const u = raw(window.uValue), covers = window.pmType !== undefined
  const shutter = shutterOf(window, where), insulates = covers && !(slats && blinds.keepsConductance && window.gpmControl === 'auto')
  return { row: [raw(window.area), annexOfWindow(window.orientation), raw(window.inclination), u, insulates ? raw(window.uValueWithPM) : u,
    ...both('c'), ...shutter,
    opens, ...openerOf(window, exposed ?? 0, automatic),
    covers ? PASSAGE[window.pmAirPassageClass] : 0,
    masks.add({ reveal: window.revealNearMask, near: baySolar.nearMasks, azimuthal: baySolar.azimuthalMasks, where }), ...(slats?.heights ?? [])],
  summer: () => [...both('e'), ...(slats?.vertical() ?? [])] }
}

/** Mean slope of the surfaces of a zone that count as roof for the wind, from the horizontal. */
function slopeOf({ walls, windows, roofs }, groups) {
  let area = 0, sum = 0
  for (const surface of [...walls, ...windows, ...roofs]) {
    if (!groups.some(({ id }) => id === surface.groupId) || lib.classifyLossSurface(surface.inclination, surface.id) !== 'roof') continue
    area += raw(surface.area)
    sum += raw(surface.area) * surface.inclination
  }
  return area > 0 ? sum / area : 0
}

export const list = rows => [rows.length, ...rows.flat()]
const rows = parts => list(parts.map(({ row }) => row))
const BANDS = ['BELOW_15_M', 'FROM_15_TO_50_M', 'ABOVE_50_M']

// Every field that this file reads, that the library's functions read for it, or that does not count for a Bbio. Any other is refused,
// so that a new field of the library is not passed over in silence.
const part = 'id name groupId area uValue orientation inclination bFactor bufferSpaceId declaredEffectiveBoundary '
const fields = Object.fromEntries(Object.entries({
  building: 'id name location zones envelope noiseZone regulatoryReferenceSurface solarizedBuffers constructionYear',
  bbio: 'initialization initialHumidity comparisonProfile sharedZoneBbio',
  envelope: 'buildingId walls windows floors roofs linearThermalBridges pointThermalBridges vrBoxes q4PaSurf windExposure',
  zone: 'id name usage groups isHeated isCooled infiltrationGeometry dwellingInfo effectiveQ4PaSurf',
  dwellingInfo: 'numberOfDwellings averageDwellingArea numberOfMainRooms dwellingAreaFraction', infiltrationGeometry: 'hZone pressureHeightBand winterTraversant crossedInFile',
  group: 'id name zoneId area volume height inertiaClass customInertia heatingSetpoint coolingSetpoint openingStackHeight residentialBbioVentilationSystems windowsToUnheatedSpaces windowSpan regulatoryReferenceSurface surventilationTraversant roomLighting',
  walls: part + 'opaqueSolar isInterior mixedGroundVoid grossArea', roofs: part + 'opaqueSolar underAttic atticBFactor', floors: part + 'type perimeter',
  windows: `id name groupId area uValue orientation inclination bFactor type openingType noiseZone aouvMaxFraction assembledSolarFactors baySolar bareLight revealNearMask
    pmType pmAirPassageClass uValueWithPM protectedAssembledSolarFactors protectedLightTransmission pmStoreIsExterior hasSecondPM pmMotorized pmDetecPres
    gpmControl gpmClockType gpmDaySchedule gpmAutoController manualVenetianOptics manualVenetianOpticsThC manualVenetianOpticsThD product buffered nonSolarizedBuffer lights`,
  vrBoxes: 'id name groupId area uValue configuration windowId bFactor bufferSpaceId',
  linearThermalBridges: 'id name type groupIds bFactor ratioPsiBoundary psiValue length radiation',
  roomLighting: 'kind edition locals evidenceRef', room: 'id type areaRatio daylightAccessRatio lamps',
  sharedZoneBbio: 'zoneId hall hallGroupId hallVentilationSystems airInlets floorAboveGround initialHumidity', airInlets: 'kind usage groupId module reverseFlowFactor highPressureModule lowerThresholdPa upperThresholdPa groups'
}).map(([kind, names]) => [kind, new Set(names.trim().split(/\s+/))]))
export function known(kind, item) {
  for (const [name, value] of Object.entries(item ?? {})) refuse(value !== undefined && !fields[kind].has(name), 'UNKNOWN_FIELD', [kind, item.id, name].filter(Boolean).join(' '))
}

/** The library takes the word, or the choice of the exposure that the method gives to every site. Both mean the same. */
export const hasNormalWind = ({ windExposure }) => windExposure === 'average' || windExposure?.kind === 'SOURCE_NORMAL_SCREENING'

/** What a building has once, and what would be passed over in silence. */
export function checkBuilding(building) {
  const { envelope } = building
  checkSunspaces(building)
  refuse(envelope.pointThermalBridges.length > 0, 'POINT_BRIDGE')
  // The library calculates every site as an average one, also where a building does not say so.
  refuse(envelope.windExposure !== undefined && envelope.windExposure !== 'average', 'SITE_WIND')
  known('building', building); known('envelope', envelope)
  for (const zone of building.zones) {
    known('zone', zone); known('dwellingInfo', zone.dwellingInfo); known('infiltrationGeometry', zone.infiltrationGeometry)
    refuse(zone.infiltrationGeometry === undefined || (zone.dwellingInfo === undefined && !lib.hasRooms(zone.usage)), 'INCOMPLETE', 'zone ' + zone.id)
    for (const group of zone.groups) {
      refuse(group.heatingSetpoint !== undefined && group.heatingSetpoint !== 19, 'SETPOINT', 'heating')
      refuse(group.coolingSetpoint !== undefined && group.coolingSetpoint !== COOLING, 'SETPOINT', 'cooling')
      known('group', group)
    }
  }
  for (const kind of ['walls', 'roofs', 'floors', 'windows', 'vrBoxes', 'linearThermalBridges']) for (const item of envelope[kind] ?? []) known(kind, item)
}

/** The facade and the roof through which the air of a group leaks, and their leaks. */
export function leaksOf(building, zone, group) {
  const q4 = building.envelope.q4PaSurf ?? zone.effectiveQ4PaSurf
  const { facadeAreaM2, roofAreaM2 } = lib.classifyGroupLossSurfaces(building, group.id)
  return { q4, facadeAreaM2, roofAreaM2, any: q4 * (facadeAreaM2 + roofAreaM2) > 0 }
}

const facetsOf = ({ walls, roofs, floors, linearThermalBridges }, groupId, counts, masks) => {
  const own = items => items.filter(item => item.groupId === groupId && counts(item))
  return [...own(walls).map(wall => facetOf(wall, 'Wall', masks)), ...own(roofs).map(roof => facetOf(roof, 'Roof', masks)), ...own(floors).map(floor => facetOf(floor, 'Floor', masks))]
    .filter(Boolean).concat(linearThermalBridges.filter(bridge => bridge.groupIds.includes(groupId) && counts(bridge)).flatMap(bridge => facetsOfBridge(bridge, masks)))
}
/** What the surfaces of a group let through in W/K: walls and bridges, and boxes of shutters. */
function lossesOf(building, envelope, groupId, counts) {
  let opaque = 0, bays = 0
  const groups = new Set(building.zones.flatMap(zone => zone.groups.map(({ id }) => id)))
  for (const part of lib.buildGroupEnvelopeTransmission(envelope, groupId, groups, building.id)) {
    if (!counts(part)) continue
    if (part.kind === 'opaque') opaque += part.area * part.uKBeta * part.bTherm
    else if (part.kind === 'linear-bridge') opaque += part.length * part.psi * part.bTherm
    else if (part.family === 'vr-box') bays += part.area * part.uSp * part.bTherm
  }
  return { opaque, bays }
}

/** The surfaces of one group and what they let through. Walls and bridges behind a glazed space stand in the list of that space. */
function surfacesOf(building, group, { noise, opens, automatic, blinds }) {
  const masks = new Masks(), behind = behindGlass(building), counts = ({ id }) => !behind.has(id), envelope = envelopeWithout(building)
  const windows = building.envelope.windows.filter(({ groupId }) => groupId === group.id).map(window => windowOf(window, { masks, noise, automatic, blinds, opens: behind.has(window.id) ? [] : opens }))
  return { masks, windows, facets: facetsOf(envelope, group.id, counts, masks), ...lossesOf(building, envelope, group.id, counts) }
}
/** The list of glazed spaces of a building, in one study or in one for each group, each as the engine reads it. */
export const spacesOf = (...buildings) => sunspacesOf(buildings, { newMasks: () => new Masks(), facets: (envelope, groupId, ids, masks) => facetsOf(envelope, groupId, ({ id }) => ids.has(id), masks),
  conducts: (building, envelope, groupId, ids) => lossesOf(building, envelope, groupId, ({ id }) => ids.has(id)).opaque })

/** `people`: adult equivalents in the group. `windowsBy`: the noise at each window, and which open or have a control. `numbers` and `summer` are those of `roomsOf`. */
export function partOf(building, zone, group, { people, reference, ...windowsBy }) {
  const { q4, facadeAreaM2, roofAreaM2 } = leaksOf(building, zone, group)
  const { masks, windows, facets, opaque, bays } = surfacesOf(building, group, windowsBy)
  const { amqSurf, cmqSurf } = lib.resolveGroupDailyInertia(group), area = raw(group.area)
  // The hourly heat balance divides by these three. `Room::new` in the engine has the same limits.
  refuse(opaque === 0 && facets.some(({ row: [sun, sky], summer }) => sun !== 0 || sky !== 0 || summer()[0] !== 0), 'SUN_WITHOUT_LOSS')
  refuse(opaque >= SURFACE_WM2K * (amqSurf * area), 'LOSS')
  refuse(windows.reduce((sum, { row: [size] }) => sum + size, 0) >= INNER_SURFACES * area, 'GLASS')
  const { hZone, pressureHeightBand, winterTraversant } = zone.infiltrationGeometry
  // Wind that cannot cross a zone has the same effect at any height, and then no band is declared.
  const band = winterTraversant === false && pressureHeightBand === undefined ? 0 : BANDS.indexOf(pressureHeightBand)
  if (band < 0) throw new Refused('SITE_WIND', String(pressureHeightBand))
  const inner = (group.windowsToUnheatedSpaces ?? []).map(({ area, aouvMaxFraction, orientation, inclination, noiseZone }) =>
    [annexOfWindow(orientation), inclination, area * aouvMaxFraction, NOISE[noiseZone]])
  const numbers = (flows, start) => [VERSION, area, reference, raw(group.volume), people, amqSurf, cmqSurf, opaque, bays,
    q4, facadeAreaM2, roofAreaM2, slopeOf(building.envelope, zone.groups), raw(hZone), band,
    ...[undefined, { heightAsEntered: true }].map(rule => raw(lib.resolveOpeningStackHeight(zone.usage, group, rule))),
    ...flows, ...start, ...list(masks.blocks), ...rows(facets), ...rows(windows), ...list(inner)]
  return { numbers, summer: () => [...facets, ...windows].flatMap(part => part.summer()) }
}

export const peopleOf = ({ usage, dwellingInfo: { averageDwellingArea, numberOfDwellings } }) => lib.OccupancyCalculator.calculateNadeq(usage, averageDwellingArea, numberOfDwellings)
/** A house of one group without a glazed space, which has a way of its own into the engine. */
export const isPlainHouse = ({ zones, solarizedBuffers }) => !solarizedBuffers?.length && zones.length === 1 && zones[0].groups.length === 1 && zones[0].usage === HOUSE

/**
 * The rooms of a house and what is around them, for each calculation. `numbers` takes what differs: the flow of the supply and of the extracted air, and
 * air, mass and moisture before the first hour. `opens`: the windows that open, where not all do. `summer`: what only the DH reads.
 */
export function roomsOf(building, blinds, opens) {
  refuse(building.zones.length !== 1 || building.zones[0].groups.length !== 1, 'SEVERAL_ZONES')
  const [zone] = building.zones, [group] = zone.groups
  refuse(!isPlainHouse(building), 'NOT_A_HOUSE')
  refuse(group.heatingSetpoint === undefined, 'SETPOINT', 'heating')
  checkBuilding(building)
  refuse(!leaksOf(building, zone, group).any, 'NO_LEAK')
  const noise = lib.resolveBayOpeningNoiseExposure(building)
  return { zone, group, ...partOf(building, zone, group, { people: peopleOf(zone), reference: building.regulatoryReferenceSurface.value, noise, opens, blinds }) }
}

/** The list for the engine, once every number in it is one. */
export function complete(values) {
  const numbers = Float64Array.from(values), missing = numbers.findIndex(value => !Number.isFinite(value))
  refuse(missing >= 0, 'INCOMPLETE', 'number ' + missing)
  return numbers
}

/** Air, mass and moisture before the first hour. `moisture`: the list of the zone or of the building. */
function startOf({ initialization }, group, moisture) {
  const { air, mass } = initialization?.fixed ?? {}, own = Array.isArray(moisture) ? moisture.filter(({ groupId }) => groupId === group.id) : []
  refuse(initialization?.mode !== 'fixed' || !Number.isFinite(mass) || own.length !== 1, 'START')
  return [air === 'setpoint' ? raw(group.heatingSetpoint) : air, mass, raw(own[0].humidity)]
}
/** `ofHall`: the systems of the group that is the hall of its zone. There may be several or none. */
function flowsOf(group, ofHall) {
  const all = ofHall ? ofHall.map(system => lib.resolveResidentialBbioVentilationFlows(group.id, [system]))
    : [lib.resolveAuthoredResidentialBbioVentilationFlows(group.id, group.residentialBbioVentilationSystems)]
  return ['supply', 'extract'].map(side => all.reduce((sum, flows) => sum + raw(flows[side]), 0))
}

/** The inlets of one group, from the list of its zone or those of its only group. */
function inletsOfGroup(inlets, group) {
  if (!['group-fixed-exterior', 'group-pressure-regulating-exterior'].includes(inlets.kind)) return inletsOf(inlets, group.id)
  known('airInlets', inlets)
  const own = inlets.groups.find(({ groupId }) => groupId === group.id)
  refuse(own === undefined, 'VENTILATION', 'air inlets')
  return inletsOf(own.kind === 'none' ? 'NONE' : { ...inlets, ...own }, group.id)
}

/** The kinds of rooms by their place in `table_78::ROOMS` of the engine. */
const ROOMS = { OFFICE: 0, MEETING_ROOM: 1, CIRCULATION: 2, SANITARY: 3, CLASSROOM: 4, REST_ROOM: 5, COMPUTER_ROOM: 7, LECTURE_HALL: 8, MULTIPURPOSE_ROOM: 8, LIBRARY: 9, STAFF_ROOM: 10,
  SERVICE_ROOM: 12, PLAYROOM: 16, RESTAURANT: 17, KITCHEN: 18, SALES_AREA: 19, LARGE_SALES_AREA: 20, SHOWERS: 21, SPORTS_HALL: 29,
  BEDROOM: 13, BREAKFAST_ROOM: 14, BAR: 15, COMMON_ROOM: 22, CARE_ROOM: 23, WAITING_ROOM: 24, PRODUCTION_AREA: 25, PRODUCTION_HALL: 25, PASSENGER_AREA: 26, SHOP: 27, SECURITY_CHECK: 28 }
const LIBRARIES = 6, INDUSTRY = [23, 24]
/** Tableau 78 has other names for the same rooms in some uses: toilets with changing rooms in primary schools, crèches, airports, industry and private sports buildings, and « salles polyvalentes » in a library. */
const OTHER_NAMES = { SANITARY: { in: [4, 12, 22, ...INDUSTRY, 28], room: 6 }, MULTIPURPOSE_ROOM: { in: [LIBRARIES], room: 11 } }
const roomOf = (type, usage) => OTHER_NAMES[type]?.in.includes(usage) ? OTHER_NAMES[type].room : ROOMS[type]
/** `type_baie_l` of the engine is the place in this list. */
const LIGHTS = ['LARGE_ROOM', 'LARGE_ROOM_EVENLY', 'OTHER_ROOMS']
/** The rooms of a group and which of them each window lights. `lampsOf` gives the installed lamps of a room, for the DH alone. */
export function lightOf(building, { usage }, { id, roomLighting }, lampsOf = () => []) {
  known('roomLighting', roomLighting)
  const windows = building.envelope.windows.filter(({ groupId }) => groupId === id).map(({ lights = 'OTHER_ROOMS' }) => LIGHTS.indexOf(lights))
  return [windows.includes(1) ? 1 : 0, ...list(roomLighting.locals.map(room => {
    known('room', room)
    return [roomOf(room.type, usage), room.areaRatio, room.daylightAccessRatio, ...lampsOf(room, usage)]
  })), ...windows]
}

/** How the groups of a zone share their air: 0 not, 1 through an imaginary hall, and from 2 on the group that is the hall. */
function airOf(zone, shared) {
  if (shared?.hall === 'REAL') return 2 + zone.groups.findIndex(({ id }) => id === shared.hallGroupId)
  return shared ? 1 : 0
}

function zoneOf(building, bbio, zone, { noise, timetables }) {
  const shared = [bbio.sharedZoneBbio ?? []].flat().find(({ zoneId }) => zoneId === zone.id)
  known('sharedZoneBbio', shared)
  const leaks = zone.groups.map(group => leaksOf(building, zone, group))
  refuse(!(shared ? leaks.some(({ any }) => any) : leaks.every(({ any }) => any)), 'NO_LEAK')
  const flats = zone.usage === FLATS, rooms = lib.hasRooms(zone.usage), people = rooms ? 0 : peopleOf(zone), area = zone.groups.reduce((sum, group) => sum + raw(group.area), 0)
  const alone = building.zones.length === 1 && zone.groups.length === 1
  const groups = zone.groups.map(group => {
    const reference = group.regulatoryReferenceSurface?.value ?? (alone ? building.regulatoryReferenceSurface.value : NaN)
    const { numbers } = partOf(building, zone, group, { people: people * raw(group.area) / area, reference, noise, blinds: blindsIn('bbio', namesOf('bbio', bbio.comparisonProfile)) })
    return [flats && group.surventilationTraversant ? 1 : 0, ...inletsOfGroup(shared?.airInlets ?? 'NONE', group),
      ...numbers(rooms ? [0, 0] : flowsOf(group, group.id === shared?.hallGroupId ? shared.hallVentilationSystems : undefined), startOf(bbio, group, shared ? shared.initialHumidity : bbio.initialHumidity)), ...(rooms ? lightOf(building, zone, group) : [])]
  })
  return [zone.usage, flats ? timetables(timetablesOf(zone.dwellingInfo.dwellingAreaFraction, true)) : rooms ? timetables(timetablesOfUse(zone.usage)) : 0, airOf(zone, shared), zone.infiltrationGeometry.winterTraversant ? 1 : 0,
    ...(shared ? [raw(building.location.altitude), raw(shared.floorAboveGround)] : [0, 0]), ...list(groups)]
}

/**
 * Every number of a house, or of a building with flats, another use, several groups or several zones, for the Bbio, or a refusal. Nothing is calculated for an hour here.
 * `timetables` gives the timetables of a zone to the engine and returns their number there.
 */
export function numbersOf({ building, bbio }, timetables = () => 0) {
  known('bbio', bbio)
  if (isPlainHouse(building) && bbio.sharedZoneBbio === undefined) {
    const { group, numbers } = roomsOf(building, blindsIn('bbio', namesOf('bbio', bbio.comparisonProfile)))
    return complete(numbers(flowsOf(group), startOf(bbio, group, bbio.initialHumidity)))
  }
  for (const { usage } of building.zones) refuse(usage !== HOUSE && usage !== FLATS && !lib.hasRooms(usage), 'NOT_A_HOUSE', 'use ' + usage)
  for (const { hall } of [bbio.sharedZoneBbio ?? []].flat()) refuse(hall !== 'NONE' && hall !== 'FICTITIOUS' && hall !== 'REAL', 'SHARED_AIR')
  checkBuilding(building)
  const noise = lib.resolveBayOpeningNoiseExposure(building)
  const spaces = spacesOf(building)
  return complete([BUILDING_VERSION, ...list(building.zones.map(zone => zoneOf(building, bbio, zone, { noise, timetables }))), ...(spaces.length ? list(spaces) : [])])
}

/**
 * Whether the numbers of a study go in by `building_bbio`. The library has two readings there that a house does not need: heights count from the floor of
 * the zone (AMB-170), and declared air inlets count.
 */
export const isBuilding = ({ building, bbio }) => !isPlainHouse(building) || bbio.sharedZoneBbio !== undefined
export const rulesOfBuilding = ['zone-air-balance.origin-of-the-altitudes=from-the-floor', 'bbio-ventilation.inlets-of-the-project=as-designed']

const WEATHER = ['outdoorC', 'skyC', 'humidityKgPerKg', 'windMs', 'directNormalWm2', 'diffuseHorizontalWm2', 'solarElevationRad', 'solarAzimuthRad',
  'directNormalLux', 'diffuseHorizontalLux', 'coldWaterC']

export function inletsOf(inlets, groupId) {
  if (inlets === 'NONE') return [0, 0, 0, 0, 0, 1]
  refuse(inlets.groupId !== groupId, 'VENTILATION', 'air inlets')
  const { module, reverseFlowFactor } = inlets
  if (inlets.kind === 'fixed-exterior') return [0, module, 0, 0, 0, reverseFlowFactor]
  refuse(inlets.kind !== 'pressure-regulating-exterior', 'VENTILATION', inlets.kind)
  return [1, module, inlets.highPressureModule, inlets.lowerThresholdPa, inlets.upperThresholdPa, reverseFlowFactor]
}

/** The windows that people open, by their id, once the way they open is one that this calculation knows. */
export function openedBays(declared) {
  if (declared === 'NONE') return []
  refuse(declared.kind !== 'MANUAL_UNPROTECTED' && declared.kind !== 'MANUAL_WITH_PM1', 'OPENING', declared.kind)
  refuse(declared.hygienicWindowAeration !== 'NONE' || declared.initialTemperatureOnlyRatios?.some(start => start.ratio !== 0), 'OPENING')
  return declared.bayIds
}

/** One year of one place: what the library itself takes for each hour, after its corrections for the site. */
export function weatherOf(climate, scenario = 'Th-BC') {
  const year = new Float64Array(1 + 8760 * WEATHER.length), hot = scenario === 'Th-D'
  year[0] = hot ? 1 : 0
  for (let hour = 0; hour < 8760; hour++) {
    const now = climate.hour(scenario, hour)
    // The Bbio does not read the cold water, and a climate for it alone may have none. `hasColdWater` is asked before a Cep.
    WEATHER.forEach((name, k) => { year[1 + hour * WEATHER.length + k] = now[name] ?? (name === 'coldWaterC' && !hot ? 0 : NaN) })
  }
  return year
}
export const hasColdWater = climate => Number.isFinite(climate.hour('Th-BC', 0).coldWaterC)

/** Lists that may be left out, up to the last one with something in it. One with `numbers` is more than a list, and nothing of it is 0. */
export function upToLast(...lists) {
  const filled = lists.findLastIndex(of => of.numbers || of.length > 0)
  return lists.slice(0, filled + 1).flatMap(of => of.numbers ?? list(of))
}
