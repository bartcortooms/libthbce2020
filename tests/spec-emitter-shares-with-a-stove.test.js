// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { resolvePelletComplementaryEmission } from '../dist/method/core/thermal-model/dh-heating-emission.js'
import { resolveManualLogComplementaryEmission } from '../dist/method/core/thermal-model/manual-log-heating-emission.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/emitter-shares-with-a-stove.json', import.meta.url), 'utf8'))
const near = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute)

const source = 'test'
const owner = id => ({ emitterId: id, generatorId: `${id} generator`, generationId: `${id} generation`, source })

function electric (id, rooms) {
  return {
    ...owner(id),
    rooms: rooms.map(({ roomId, areaM2 }) => ({ roomId, areaM2, source })),
    convectionCategory: 'AIR_HEATING',
    spatialClass: 'C',
    ceilingBand: 'BELOW_4',
    temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' },
    servedEnergyRatio: 1,
    presenceDetection: 'NONE',
    localFans: 'NONE',
    backLoss: 'NONE',
    boost: 'NONE'
  }
}

/** One room for each part of the house. The library starts from rooms, not from parts. */
function house ({ S_A: living, S_B: bedrooms, S_SDB: bathroom, S_hors: far }) {
  const room = (roomId, areaM2, use, part) => ({ roomId, areaM2, source, use, part, levelId: 'ground', additionalEmitterReservation: 'NONE' })
  const rooms = {
    A: room('living', living, 'DAY', 'A'),
    B: room('bedrooms', bedrooms, 'NIGHT', 'B'),
    BATH: room('bathroom', bathroom, 'BATHROOM', 'BATH'),
    ...(far === 0 ? {} : { O: room('far', far, 'NIGHT', 'O') })
  }
  const groupAreaM2 = living + bedrooms + bathroom + far
  return {
    rooms,
    group: {
      groupId: 'home',
      groupAreaM2,
      levelId: 'ground',
      connections: [{ firstRoomId: 'living', secondRoomId: 'bedrooms', kind: 'OPENABLE_DOOR', source }],
      roomCoverage: 'COMPLETE_ACTUAL_ROOMS',
      levelInventory: [{ levelId: 'ground', areaM2: groupAreaM2, source }],
      generationScope: 'EACH_SERVES_ONLY_THIS_GROUP',
      programming: 'ONE_GROUP_COMMON_PROGRAMMING',
      distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0',
      source
    }
  }
}

const stove = extra => ({ ...owner('stove'), stoveRoomId: 'living', stopControl: 'MANUAL', presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE', ...extra })

function withThermostat (given) {
  const { rooms, group } = house(given)
  const heater = { A: 'NONE', B: 'B_ELECTRIC', BATH: 'BATH_ELECTRIC', O: 'O_ELECTRIC' }
  return resolvePelletComplementaryEmission({
    kind: 'PELLET_STOVE_B_ELECTRIC_BATH_ELECTRIC',
    ...group,
    rooms: Object.values(rooms).map(room => ({ ...room, complementaryEmitter: heater[room.part] })),
    stove: stove({ type: 'NON_ACCUMULATION_PELLET', temperatureRegulation: 'ROOM_THERMOSTAT' }),
    electricB: electric('convectors', [rooms.B]),
    electricBath: electric('rail', [rooms.BATH]),
    ...(rooms.O ? { outsideElectric: { kind: 'DISTINCT', emitter: electric('others', [rooms.O]), source } } : {})
  }).shares
}

function byHand (given) {
  const { rooms, group } = house(given)
  const principal = (id, room) => ({ ...electric(id, [room]), stopControl: 'MANUAL', temperatureRegulation: 'ROOM_THERMOSTAT' })
  const heater = { A: 'A_ELECTRIC', B: 'B_ELECTRIC', BATH: 'BATH_ELECTRIC' }
  return resolveManualLogComplementaryEmission({
    kind: 'MANUAL_LOG_STOVE_PRINCIPAL_ELECTRIC_BATH_ELECTRIC',
    ...group,
    rooms: Object.values(rooms).map(room => ({ ...room, principalEmitter: heater[room.part] })),
    stove: stove({ type: 'NON_ACCUMULATION_LOG', temperatureRegulation: 'MANUAL' }),
    electricOwnership: { kind: 'DISTINCT_AB', electricA: principal('day', rooms.A), electricB: principal('night', rooms.B) },
    electricBath: electric('rail', [rooms.BATH])
  }).shares
}

// The library has no gas stoves, always needs a part B and a bathroom, and has no rooms out of reach with a stove controlled by hand.
const known = ({ poele, S_B: bedrooms, S_SDB: bathroom, S_hors: far }) => bedrooms !== 0 && bathroom !== 0 &&
  (poele === 'wood-with-thermostat' || (poele === 'wood-by-hand' && far === 0))
const chosen = cases.filter(item => !item.readings && known(item.given))
const share = given => given.poele === 'wood-by-hand' ? byHand(given) : withThermostat(given)
const complete = chosen.filter(({ expect: wanted }) => wanted !== 'refused' && 'Rat_ch_poele' in wanted && 'Rat_s_hors' in wanted)
const allowed = ({ given, expect: wanted }) => given.poele === 'wood-by-hand' || wanted.bois_principal === 1

describe('the shares of the emitters in a house with a stove', () => {
  it.each(complete.filter(allowed))('agrees on $id', ({ given, expect: wanted }) => {
    const found = share(given)
    near(found.stove, wanted.Rat_ch_poele, 'stove')
    near(found.electricA ?? 0, wanted.Rat_s_A * wanted.Rat_t_autre_A, 'part A')
    near(found.electricB, wanted.Rat_s_B * wanted.Rat_t_autre_B, 'part B')
    near(found.electricBath, wanted.Rat_s_SDB, 'bathroom')
    near(found.electricO ?? 0, wanted.Rat_s_hors, 'rooms out of reach')
  })

  // The library refuses such a house, where the specification keeps the shares (reading wood-that-is-not-the-main-heating).
  it.each(complete.filter(item => !allowed(item)))('refuses $id, where wood is not the main heating', ({ given }) => {
    expect(() => share(given)).toThrow(/principal wood/)
  })

  it.each(chosen.filter(item => item.expect === 'refused'))('refuses $id', ({ given }) => {
    expect(() => share(given)).toThrow(/area|areas|100/i)
  })
})
