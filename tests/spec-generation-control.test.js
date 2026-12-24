// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculatePairedJouleTowelGenerationHour } from '../dist/method/simulation/paired-joule-towel-generation-hour.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/generation-control.json', import.meta.url), 'utf8'))
/** A case of the independent reading may leave out a part. */
const near = (found, wanted, name) => wanted === undefined || expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

// The library adds what is left over inside the hour of a whole house, except for two electric heaters in one group. This takes
// that function, with two halves of a group that are the same. Each half gets the demand of the case.
const source = 'test'
const rooms = ['ordinary', 'towel'].map(roomId => ({ roomId, areaM2: 50, source }))
const emitter = (id, room) => ({
  emitterId: `${id}-emitter`,
  generatorId: id,
  generationId: `${id}-generation`,
  rooms: [room],
  convectionCategory: 'WALL_RADIANT',
  spatialClass: 'B1',
  ceilingBand: 'BELOW_4',
  temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' },
  servedEnergyRatio: 1,
  presenceDetection: 'NONE',
  localFans: 'NONE',
  backLoss: 'NONE',
  boost: 'NONE',
  source
})
const pair = {
  kind: 'ORDINARY_JOULE_AND_WALL_RADIANT_TOWEL',
  groupId: 'g',
  groupAreaM2: 100,
  rooms,
  roomCoverage: 'ALL_ROOMS_DISJOINT',
  generationScope: 'EACH_SERVES_ONLY_THIS_GROUP',
  programming: 'ONE_GROUP_COMMON_PROGRAMMING',
  distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0',
  ordinary: emitter('ordinary', rooms[0]),
  towel: emitter('towel', rooms[1]),
  source
}

function hour ({ endHour, demand, power, authorized, remainingEnergy }) {
  const each = make => ({ ordinary: make('ordinary'), towel: make('towel') })
  return calculatePairedJouleTowelGenerationHour({
    emitter: pair,
    generators: each(id => ({ kind: 'DIRECT_JOULE', generatorId: id, generationId: `${id}-generation`, groupId: 'g', service: 'HEATING', nominalPower: power })),
    endHour,
    freshGroupRequest: 2 * demand,
    effectiveHeatingAuthorized: authorized,
    groupRestartActive: false,
    previous: each(id => ({ generatorId: id, generationId: `${id}-generation`, remainingEnergy, undersizedHours: 0 }))
  }).ordinary
}

/** The hour before is calculated by the library too: a heater whose power is just the heat that it gave in the case. */
function twoHours (given) {
  const before = hour({ endHour: 1, demand: given.Q_req_tot_ar_1, power: given.Q_fou_1 || 1, authorized: given.Q_fou_1 > 0, remainingEnergy: 0 })
  const demand = given.Q_sys.reduce((total, part) => total + part, 0)
  const now = hour({ endHour: 2, demand, power: 1e6, authorized: given.Aut_ch === 1, remainingEnergy: before.predecessor.remainingEnergy })
  return { before, now }
}

// The library follows the chosen reading of every ambiguity, so it is not compared with the others. Its radiators never cool. It adds what is left of the
// hot water only inside the hour of a whole house, so these cases are not compared either.
const comparable = cases.filter(item => !item.readings && item.given.id_fonction === 'heating' && !item.given.i_a_refroidi)

describe('the demand on one heater', () => {
  it.each(comparable.filter(item => item.expect !== 'refused'))('agrees on $id', ({ given, expect: wanted }) => {
    const { before, now } = twoHours(given)
    near(before.predecessor.remainingEnergy, wanted.Q_rep_1, 'Q_rep_1')
    near(now.freshDemand, wanted.Q_req_tot_sr, 'Q_req_tot_sr')
    near(now.generation.requestedEnergy, wanted.Q_req_tot_ar, 'Q_req_tot_ar')
    // The heater is strong enough here for any demand, so it gives all that is asked of it, and nothing while it is off.
    near(now.generation.suppliedEnergy, wanted.Q_req, 'Q_req')
  })

  it.each(comparable.filter(item => item.id === 'refused-negative-demand'))('refuses $id', ({ given }) => {
    expect(() => twoHours(given)).toThrow(/demand/)
  })
})
