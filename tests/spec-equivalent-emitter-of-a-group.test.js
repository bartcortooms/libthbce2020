// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  resolveDhSingleHeatingEmitter,
  resolvePairedJouleTowelEmission,
  resolvePelletComplementaryEmission
} from '../dist/method/core/thermal-model/dh-heating-emission.js'
import { resolveManualLogComplementaryEmission } from '../dist/method/core/thermal-model/manual-log-heating-emission.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/equivalent-emitter-of-a-group.json', import.meta.url), 'utf8'))

const CONVECTION = {
  'warm-air': 'AIR_HEATING',
  'radiant-on-wall': 'WALL_RADIANT',
  'floor-or-stove': 'FLOOR_OR_LOW_TEMPERATURE_RADIANT',
  'heated-wall-or-ceiling-panel': 'WALL_OR_CEILING_PANELS',
  'heated-ceiling-or-infrared': 'CEILING_OR_INFRARED'
}

/** The library takes a column of Table 82. It leaves 8 m to its caller, so this follows the chosen reading. */
function ceilingBand (height) {
  if (height < 4) return 'BELOW_4'
  if (height < 6) return 'FROM_4_TO_BELOW_6'
  return height <= 8 ? 'FROM_6_TO_BELOW_8' : 'ABOVE_8'
}

function temporalControl (e) {
  if (e.temporal_source === 'certified') return { status: 'CERTIFIED', variationK: e.delta_vt_own }
  if (e.temporal_source === 'tested') return { status: 'JUSTIFIED', measuredVariationK: e.delta_vt_own }
  return { status: 'SOURCE_DEFAULT', shutoff: e.full_stop === 'yes' ? 'TOTAL_SHUTOFF' : 'NO_TOTAL_SHUTOFF' }
}

const emittersOf = given => given.Rat_s_ch.map((_, i) => Object.fromEntries(Object.entries(given).map(([name, values]) => [name, values[i]])))
const ALONE = { servedAreaRatio: 1, servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE' }
const PRESENCE = ['NONE', 'ROOM_BY_ROOM']
const shared = e => ({ spatialClass: e.class_em, ceilingBand: ceilingBand(e.h_sp), temporalControl: temporalControl(e) })

/** One emitter as the library describes it, heating the whole group, or undefined if the library has no such emitter. */
function declaration (e) {
  if (e.appliance === 'stove-or-insert' || e.spatial_source === 'justified') return undefined
  if (e.appliance === 'joule') {
    if (e.loses_behind === 'yes') return undefined
    return { kind: 'CONVENTIONAL_SINGLE_JOULE', convectionCategory: CONVECTION[e.convection], ...shared(e), ...ALONE, presenceDetection: PRESENCE[e.Id_detection_presence], backLoss: 'NONE' }
  }
  if (e.convection === 'floor-or-stove' && e.class_em === 'A') {
    const { ceilingBand, temporalControl } = shared(e)
    return {
      kind: 'SINGLE_HYDRONIC_UNDERFLOOR',
      floorInertia: 'LOW_INERTIA',
      ceilingBand,
      temporalControl,
      ...ALONE,
      backLoss: e.loses_behind === 'yes'
        ? { boundary: 'EXTERIOR_OR_UNHEATED', internalResistanceM2KPerW: e.R_i, equivalentFloorUValueWPerM2K: e.U_e }
        : { boundary: 'HEATED_ADJACENT' }
    }
  }
  if (e.loses_behind === 'yes') return undefined
  if (e.convection === 'radiant-on-wall' && ['B3', 'C'].includes(e.class_em)) return { kind: 'SINGLE_HYDRONIC_RADIATOR', ...shared(e), ...ALONE, backLoss: 'NONE' }
  if (e.convection === 'warm-air' && ['B2', 'C'].includes(e.class_em)) {
    return { kind: 'SINGLE_NON_DUCTED_AIR', ...shared(e), ...ALONE, backLoss: 'NONE', complementaryEmitters: 'NONE', servedAreasM2: [80] }
  }
  return undefined
}

// Groups with several emitters. The library starts from rooms in m², so the shares become rooms of a group of 100 m².
const source = 'test'
const ROOMS = [
  { roomId: 'living', areaM2: 40, source, use: 'DAY', part: 'A' },
  { roomId: 'bedrooms', areaM2: 50, source, use: 'NIGHT', part: 'B' },
  { roomId: 'bathroom', areaM2: 10, source, use: 'BATHROOM', part: 'BATH' }
].map(room => ({ ...room, levelId: 'ground', additionalEmitterReservation: 'NONE' }))
const GROUP = {
  groupId: 'home',
  groupAreaM2: 100,
  generationScope: 'EACH_SERVES_ONLY_THIS_GROUP',
  programming: 'ONE_GROUP_COMMON_PROGRAMMING',
  distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0',
  source
}
const CONNECTIONS = [{ firstRoomId: 'living', secondRoomId: 'bedrooms', kind: 'OPENABLE_DOOR', source }]
const owner = id => ({ emitterId: id, generatorId: `${id} generator`, generationId: `${id} generation`, source })
const room = ({ roomId, areaM2 }) => ({ roomId, areaM2, source })

function electric (id, e, rooms) {
  return {
    ...owner(id),
    rooms: rooms.map(room),
    convectionCategory: CONVECTION[e.convection],
    ...shared(e),
    servedEnergyRatio: 1,
    presenceDetection: 'NONE',
    localFans: 'NONE',
    backLoss: 'NONE',
    boost: 'NONE'
  }
}

const stove = extra => ({ ...owner('stove'), stoveRoomId: 'living', stopControl: 'MANUAL', presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE', ...extra })

/** Each returns what the library finds, and which emitters of the case belong to each of its shares. */
const SEVERAL = {
  'convectors-and-a-towel-rail': ([convectors, rail]) => {
    const rooms = [{ roomId: 'rooms', areaM2: 95, source }, { roomId: 'bathroom', areaM2: 5, source }]
    const found = resolvePairedJouleTowelEmission({
      kind: 'ORDINARY_JOULE_AND_WALL_RADIANT_TOWEL',
      ...GROUP,
      rooms,
      roomCoverage: 'ALL_ROOMS_DISJOINT',
      ordinary: electric('convectors', convectors, [rooms[0]]),
      towel: electric('rail', rail, [rooms[1]])
    })
    return { ...found, parts: { ordinary: [0], towel: [1] } }
  },
  'stove-with-a-thermostat': ([, , convectors, rail]) => {
    const complementary = { A: 'NONE', B: 'B_ELECTRIC', BATH: 'BATH_ELECTRIC' }
    const found = resolvePelletComplementaryEmission({
      kind: 'PELLET_STOVE_B_ELECTRIC_BATH_ELECTRIC',
      ...GROUP,
      levelId: 'ground',
      rooms: ROOMS.map(item => ({ ...item, complementaryEmitter: complementary[item.part] })),
      connections: CONNECTIONS,
      roomCoverage: 'COMPLETE_SINGLE_LEVEL_ACTUAL_ROOMS',
      stove: stove({ type: 'NON_ACCUMULATION_PELLET', temperatureRegulation: 'ROOM_THERMOSTAT' }),
      electricB: electric('convectors', convectors, [ROOMS[1]]),
      electricBath: electric('rail', rail, [ROOMS[2]])
    })
    return { ...found, parts: { stove: [0, 1], electricB: [2], electricBath: [3] } }
  },
  'stove-controlled-by-hand': ([, , convectors, , rail]) => {
    const found = resolveManualLogComplementaryEmission({
      kind: 'MANUAL_LOG_STOVE_PRINCIPAL_ELECTRIC_BATH_ELECTRIC',
      ...GROUP,
      levelId: 'ground',
      rooms: ROOMS.map(item => ({ ...item, principalEmitter: item.part === 'BATH' ? 'BATH_ELECTRIC' : 'AB_ELECTRIC' })),
      connections: CONNECTIONS,
      roomCoverage: 'COMPLETE_ACTUAL_ROOMS',
      levelInventory: [{ levelId: 'ground', areaM2: 100, source }],
      stove: stove({ type: 'NON_ACCUMULATION_LOG', temperatureRegulation: 'MANUAL' }),
      electricOwnership: {
        kind: 'COMMON_AB',
        electricAB: { ...electric('convectors', convectors, ROOMS.slice(0, 2)), stopControl: 'MANUAL', temperatureRegulation: 'ROOM_THERMOSTAT' }
      },
      electricBath: electric('rail', rail, [ROOMS[2]])
    })
    return { ...found, parts: { stove: [0, 1], electricAB: [2, 3], electricBath: [4] } }
  }
}

const near = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThan(absolute)

const RESULTS = {
  P_sd_eq_ch: 'sensorAirFraction',
  P_em_eq_ch: 'convectiveFraction',
  delta_vt_eq_ch: 'temporalVariation',
  delta_vs_eq_ch: 'spatialVariation',
  delta_presence_eq_ch: 'presenceCorrection'
}

/** The cases of the independent reader do not give every result. */
function sameEquivalent (found, wanted) {
  const names = Object.keys(RESULTS).filter(name => name in wanted)
  expect(names.length).toBeGreaterThan(0)
  for (const name of names) near(found[RESULTS[name]], wanted[name], name)
}

// The library has no general group of emitters, presence detection only for electric heaters without another appliance, no justified
// variation in space, and a stove only beside electric heaters. It is not compared with cases that need them.
describe('one equivalent heating emitter for a group', () => {
  const chosen = cases.filter(item => !item.readings)
  const calculated = chosen.filter(item => item.expect !== 'refused')

  for (const { id, given, expect: wanted, intermediate } of calculated.filter(item => item.intermediate)) {
    const known = emittersOf(given).map((e, i) => [declaration(e), i]).filter(([declared]) => declared)
    if (known.length === 0) continue
    it(`agrees on each emitter that it knows in ${id}`, () => {
      for (const [declared, i] of known) {
        const found = resolveDhSingleHeatingEmitter(declared)
        near(found.spatialVariation, intermediate.delta_vs_ch[i], 'delta_vs_ch')
        near(found.temporalVariation, intermediate.delta_vt_ch[i], 'delta_vt_ch')
        near(found.convectiveFraction, intermediate.P_emconv_ch[i], 'P_emconv_ch')
        near(found.backLossFraction, wanted.P_per[i], 'P_per')
      }
    })
  }

  const alone = calculated.filter(({ given }) => {
    const [e, ...others] = emittersOf(given)
    return e && others.length === 0 && e.Rat_s_ch * e.Rat_t_ch === 1 && (e.Id_detection_presence === 0 || e.appliance === 'joule') && declaration(e)
  })
  it.each(alone)('agrees on the whole of $id', ({ given, expect: wanted }) => {
    sameEquivalent(resolveDhSingleHeatingEmitter(declaration(emittersOf(given)[0])), wanted)
  })

  // AMB-205: electric heaters of several kinds, each in its own rooms.
  const heaters = calculated.filter(({ given }) => {
    const all = emittersOf(given)
    return all.length > 1 && all.every(e => e.appliance === 'joule' && e.Rat_t_ch === 1 && declaration(e)) && Math.abs(all.reduce((sum, e) => sum + e.Rat_s_ch, 0) - 1) < 1e-9
  })
  it('has cases with several kinds of electric heaters', () => expect(heaters.length).toBeGreaterThan(0))
  it.each(heaters)('agrees on the electric heaters of $id', ({ given, expect: wanted }) => {
    const [main, ...others] = emittersOf(given)
    const otherHeaters = others.map(e => ({ servedAreaRatio: e.Rat_s_ch, convectionCategory: CONVECTION[e.convection], ...shared(e), presenceDetection: PRESENCE[e.Id_detection_presence] }))
    sameEquivalent(resolveDhSingleHeatingEmitter({ ...declaration(main), otherHeaters }), wanted)
  })
  it('refuses electric heaters that leave no floor to the first kind', () => {
    const [main] = emittersOf(heaters[0].given), kind = { convectionCategory: 'WALL_RADIANT', ...shared(main), presenceDetection: 'NONE' }
    for (const parts of [[1], [0], [0.5, 0.5]]) {
      expect(() => resolveDhSingleHeatingEmitter({ ...declaration(main), otherHeaters: parts.map(servedAreaRatio => ({ servedAreaRatio, ...kind })) })).toThrow()
    }
  })

  it.each(Object.keys(SEVERAL))('agrees on %s', id => {
    const { given, expect: wanted } = cases.find(item => item.id === id)
    const { equivalent, shares, parts } = SEVERAL[id](emittersOf(given))
    sameEquivalent(equivalent, wanted)
    for (const [name, members] of Object.entries(parts)) near(shares[name], members.reduce((sum, i) => sum + wanted.Rat_eff_ch[i], 0), name)
  })

  // The library has no input for a ceiling height. It refuses every share but 1, so such a case would show nothing.
  const comparable = chosen.filter(({ id, expect: wanted }) => wanted === 'refused' && !/share|ceiling/.test(id))
  it.each(comparable)('refuses $id', ({ given }) => {
    const declared = declaration(emittersOf(given)[0])
    expect(declared).toBeDefined()
    expect(() => resolveDhSingleHeatingEmitter(declared)).toThrow()
  })
})
