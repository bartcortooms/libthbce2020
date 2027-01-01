// Ordinary houses at random, the same for the same number. Written straight as a declaration of the library, so that every field that a
// Bbio depends on can take any value. Nobody would build most of them.
const step = seed => () => {
  seed = seed + 0x6D2B79F5 | 0
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
  return ((t ^ t >>> 14) >>> 0) / 4294967296
}
const ZONES = ['H1a', 'H1b', 'H1c', 'H2a', 'H2b', 'H2c', 'H2d', 'H3']
const DEPARTMENT = { H1a: '75', H1b: '57', H1c: '69', H2a: '35', H2b: '49', H2c: '33', H2d: '26', H3: '13' }

export function dice(seed) {
  const next = step(seed)
  const between = (low, high) => low + (high - low) * next()
  return { chance: share => next() < share, between, one: list => list[Math.floor(next() * list.length)], whole: (low, high) => Math.floor(between(low, high + 1)) }
}

function azimuthalMasks({ chance, between, one, whole }) {
  const horizon = top => {
    const from = whole(0, 35), wide = whole(1, 20)
    return Array.from({ length: 36 }, (_, k) => (k - from + 36) % 36 < wide ? between(2, top) : 0)
  }
  const masks = []
  if (chance(0.3)) masks.push({ kind: 'permanent', horizon: horizon(35) })
  if (chance(0.1)) masks.push({ kind: 'permanent', horizon: horizon(60) })
  if (chance(0.15)) masks.push({ kind: 'deciduous', horizon: horizon(50), ...one([{ vegetationStart: 2161, vegetationEnd: 6553 }, { vegetationStart: 2508, vegetationEnd: 7310 }]) })
  return masks
}

function nearMasks({ chance, between }, [width, height]) {
  const fin = kind => ({ kind, depth: between(0.1, 2), clearance: chance(0.5) ? 0 : between(0, 2), width })
  return [...(chance(0.4) ? [fin('vertical-left')] : []), ...(chance(0.4) ? [fin('vertical-right')] : []),
    ...(chance(0.7) ? [{ kind: 'horizontal-head', depth: between(0.1, 3), clearance: between(0, 1), width, height, engineeringAssumption: 'AMB-043' }] : [])]
}

function shutter({ chance, between, one, whole }, solar) {
  const kind = one(['none', 'hand', 'motor', 'automatic', 'assumed'])
  if (kind === 'none') return {}
  const blind = chance(0.3), share = between(0.05, 0.4)
  const product = {
    pmType: blind ? 'store_enroulable' : 'volet', pmAirPassageClass: whole(0, 4), uValueWithPM: between(0.7, 1.2),
    protectedAssembledSolarFactors: Object.fromEntries(Object.entries(solar).map(([when, { sw1, sw2, sw3 }]) => [when, { sw1: sw1 * share, sw2: sw2 * 0.8, sw3 }])),
    protectedLightTransmission: { global: 0.05, diffuse: 0.03 }, ...(blind ? { pmStoreIsExterior: chance(0.7) } : {})
  }
  if (kind === 'hand' || kind === 'motor') return { ...product, gpmControl: 'manual', pmMotorized: kind === 'motor' }
  const low = between(20, 25), clock = whole(0, 2)
  return { ...product, gpmControl: 'auto', gpmClockType: clock, pmDetecPres: chance(0.4),
    ...(clock === 2 ? { gpmDaySchedule: Object.fromEntries(['winter', 'mid', 'summer'].map(season => [season, { startHour: whole(5, 9), endHour: whole(17, 24) }])) } : {}),
    gpmAutoController: { eclimAutoLux: between(5000, 60000), tophLimHighC: low + between(0, 3), tophLimLowC: low, ...(kind === 'assumed' ? { temperaturesAssumed: true } : {}),
      ...(blind ? { vventlimAutoMs: between(2, 12) } : {}) } }
}

function windowAt(at, area, orientation, inclination, { random, noise, groupId }) {
  const { chance, between, one } = random, upright = inclination === 90
  const width = between(0.6, 3.5), size = [width, area / width], sw1 = between(0.15, 0.6)
  const solar = { c: { sw1, sw2: between(0.02, 0.12), sw3: chance(0.2) ? 0.01 : 0 }, e: { sw1: sw1 * 0.9, sw2: 0.08, sw3: 0 } }
  const contour = upright && chance(0.3) ? nearMasks(random, size) : []
  const tli = between(0.3, 0.75), none = { kind: 'none' }, of = kind => contour.find(mask => mask.kind === kind) ?? none
  const lateral = contour.some(mask => mask.kind !== 'horizontal-head'), over = contour.some(mask => mask.kind === 'horizontal-head')
  return {
    id: 'window-' + at, name: 'Window ' + at, groupId, area, orientation, inclination, uValue: between(0.7, 1.8), assembledSolarFactors: solar,
    ...(contour.length ? {
      bareLight: { kind: 'product-tlw', tlw: tli, integration: { kind: 'transparent', width: size[0], height: size[1], opaqueWallThickness: 0.35, framePosition: 'other',
        integrationFamily: 'destination-handled-lateral-or-overhang', diffusion: { kind: 'non-diffusing' } } },
      revealNearMask: { kind: 'equivalent-contour-inclusive', physicalInstallation: lateral && over ? 'lateral-and-overhang' : over ? 'overhang' : 'lateral-only',
        left: of('vertical-left'), right: of('vertical-right'), head: of('horizontal-head'),
        ...(chance(0.6) ? { reveal: { depth: between(0.05, 0.3), width: size[0], height: size[1] } } : {}) }
    } : { bareLight: { kind: 'declared-integrated', tliSp: tli, tlidSp: tli * between(0, 1) }, revealNearMask: none }),
    baySolar: { exposure: 'EXTERIOR_AIR', azimuthalMasks: azimuthalMasks(random), nearMasks: [], bSolar: 1 },
    aouvMaxFraction: one([0, 0.4, 0.4, 0.9]), hasSecondPM: false, type: 'window', ...shutter(random, solar), ...(noise ? { noiseZone: noise() } : {})
  }
}

const COMMON = groupId => ({ groupIds: [groupId], bFactor: 1, ratioPsiBoundary: { kind: 'EXTERIOR' } })

/** Flat, two slopes with windows in them, or a ceiling under an attic. */
function addRoof(context, { roofs, windows, sides, footprint, add, inSun }) {
  const { chance, between, one } = context.random
  const roof = one(['flat', 'slopes', 'attic'])
  if (roof === 'slopes') {
    const inclination = one([between(5, 12), between(12, 30), between(30, 59)])
    for (const { orientation } of [sides[0], sides[2]]) {
      const slope = footprint / 2 / Math.cos(inclination * Math.PI / 180), glass = chance(0.5) ? between(0.5, 3) : 0
      if (glass) windows.push(windowAt(windows.length, glass, orientation, inclination, context))
      add(roofs, 'slope', { area: slope - glass, uValue: between(0.08, 0.25), orientation, inclination, opaqueSolar: inSun([]) })
    }
  } else if (roof === 'flat') add(roofs, 'flat', { area: footprint, uValue: between(0.08, 0.25), orientation: 'H', inclination: 0, opaqueSolar: { ...inSun([]), azimuthalMasks: [] } })
  else {
    const bTherm = between(0.8, 1)
    add(roofs, 'ceiling', { area: footprint, uValue: 0.1, orientation: 'H', inclination: 0, declaredEffectiveBoundary: { kind: 'DECLARED_EFFECTIVE', azimuthalMasks: [], nearMasks: [],
      factorSource: 'DECLARED', bTherm, bSolar: chance(0.5) ? 0 : 1, bVoute: chance(0.5) ? 0 : 1, sfC: 0.01, sfE: 0.01 } })
  }
}

/** @param base a declaration of the library, for all that this does not change */
export function randomHouse(seed, base) {
  const random = dice(seed), { chance, between, one, whole } = random
  const house = structuredClone(base), { building } = house, [zone] = building.zones, [group] = zone.groups, groupId = group.id
  const climateZone = ZONES[seed % 8]
  const altitude = one([between(0, 400), between(401, 800), between(801, 1500)])
  building.location = { ...building.location, climateZone, altitude, department: DEPARTMENT[climateZone], postalCode: DEPARTMENT[climateZone] + '000' }
  const storeys = whole(1, 3), footprint = between(40, 130), ceiling = between(2.4, chance(0.3) ? 4.5 : 2.8), area = footprint * storeys * between(0.85, 0.98)
  Object.assign(group, { area, volume: footprint * storeys * ceiling, height: ceiling, inertiaClass: whole(0, 5) })
  if (group.inertiaClass === 0) group.customInertia = { Amq_surf: between(2.5, 3.5), Cmq_surf: between(80, 400) }
  group.openingStackHeight = one([{ kind: 'GENERAL' }, { kind: 'GENERAL', heightInFile: between(0, 9) }, { kind: 'INDIVIDUAL_HOUSING', sharedDwellingOpeningSpan: between(4.1, 9) },
    { kind: 'TALL_ROOMS', roomOpeningSpans: [between(4.1, 9), between(4.1, 9)] }])
  group.residentialBbioVentilationSystems[0].hygieneFlow = between(60, 200)
  building.regulatoryReferenceSurface.value = area
  Object.assign(zone, { isCooled: chance(0.3) })
  Object.assign(zone.dwellingInfo, { averageDwellingArea: area, numberOfMainRooms: whole(2, 7) })
  Object.assign(zone.infiltrationGeometry, { hZone: ceiling * storeys + 0.3 * (storeys - 1), pressureHeightBand: chance(0.9) ? 'BELOW_15_M' : 'FROM_15_TO_50_M' })
  const NOISE = ['BR1', 'BR2', 'BR3'], perBay = chance(0.3)
  const noise = perBay ? () => one(NOISE) : undefined
  building.noiseZone = perBay ? { kind: 'per-bay' } : one(NOISE)
  if (chance(0.3)) {
    group.windowsToUnheatedSpaces = Array.from({ length: whole(1, 2) }, (_, k) => ({ id: 'inner-' + k, area: between(0.5, 4), orientation: one(['N', 'E', 'S', 'W']),
      inclination: 90, aouvMaxFraction: one([0.4, 0.9]), noiseZone: perBay ? one(NOISE) : building.noiseZone }))
  }

  // Four sides, turned by any angle, or a rectangle in the four directions of the compass.
  const long = Math.sqrt(footprint * between(1, 2.5)), wide = footprint / long, turned = chance(0.5) ? between(0, 90) : undefined
  const sides = [long, wide, long, wide].map((length, k) => ({ length, orientation: turned === undefined ? ['S', 'W', 'N', 'E'][k] : (180 + 90 * k + turned) % 360 }))
  const { walls, windows, roofs, floors, linearThermalBridges: bridges } = building.envelope
  walls.length = windows.length = roofs.length = floors.length = bridges.length = 0
  const colour = () => one(['CLAIR', 'MOYEN', 'SOMBRE', 'NOIR'])
  const inSun = near => ({ exposure: 'EXTERIOR', azimuthalMasks: azimuthalMasks(random), nearMasks: near, factorSource: 'COLOR_CLASS', colorClass: colour(), bSolar: 1 })
  const u = between(0.1, 0.4), context = { random, noise, groupId }
  const add = (list, kind, more) => list.push({ id: kind + '-' + list.length, name: kind, groupId, ...more })
  for (const { length, orientation } of sides) {
    let gross = length * ceiling * storeys
    if (chance(0.15)) continue // a party wall
    const glass = Array.from({ length: whole(0, 2) }, () => between(0.5, Math.min(12, gross / 4)))
    for (const each of glass) windows.push(windowAt(windows.length, each, orientation, 90, context))
    gross -= glass.reduce((sum, each) => sum + each, 0)
    // Soil against the wall, or an unheated space behind a part of it.
    if (chance(0.2)) {
      const part = gross * between(0.1, 0.4)
      gross -= part
      add(walls, 'buried', { area: part, uValue: between(0.1, 0.3), orientation, inclination: 90, opaqueSolar: { exposure: 'NOT_EXPOSED', reason: 'GROUND_CONTACT' } })
    }
    if (chance(0.2)) {
      const part = gross * between(0.1, 0.4)
      gross -= part
      add(walls, 'garage', { area: part, uValue: 0.3, orientation, inclination: 90, isInterior: true, bFactor: between(0.4, 1), opaqueSolar: { exposure: 'NOT_EXPOSED', reason: 'BUFFER_SPACE' } })
    }
    add(walls, 'wall', { area: gross, uValue: u, orientation, inclination: 90, opaqueSolar: inSun(chance(0.2) ? nearMasks(random, [length, ceiling]) : []) })
  }
  addRoof(context, { roofs, windows, sides, footprint, add, inSun })
  add(floors, 'slab', { area: footprint, perimeter: 2 * (long + wide), uValue: between(0.1, 0.3), type: 'GROUND_CONTACT', bFactor: 1 })
  const bridge = (length, radiation) => bridges.push({ id: 'bridge-' + bridges.length, name: 'Bridge', type: 'declared', ...COMMON(groupId), psiValue: between(0.02, 0.5), length,
    radiation: { sfC: between(0, 0.03), sfE: 0.01, ...radiation } })
  for (const length of [2 * (long + wide), 2 * (long + wide), 4 * ceiling]) bridge(length, { mode: 'SIMPLIFIED' })
  if (chance(0.3)) bridge(between(2, 12), { mode: 'DETAILED', annexAzimuth: between(0, 360), inclination: 90, masks: 'NONE', exposure: { kind: 'EXTERIOR' } })
  building.envelope.q4PaSurf = between(0.15, 1.2)
  house.assumptions = []
  house.bbio.initialization.fixed.mass = between(15, 20)
  return { house, climateZone, altitude }
}
