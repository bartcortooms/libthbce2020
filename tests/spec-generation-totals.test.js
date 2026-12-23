// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculatePairedJouleTowelGenerationHour } from '../dist/method/simulation/paired-joule-towel-generation-hour.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/generation-totals.json', import.meta.url), 'utf8'))

// The library counts the hours of heaters that are too weak for each heater, and adds up energy inside the hour of a whole house.
// So only the count and the warnings of a generation with heating are compared here. This takes two heaters that are the same.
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
const POWER = 1000
const END_HOUR = 5000

function hour ({ Q_rep_ch: missing, id_relance_ch: restart, Nb_sousdim_ch_1: undersizedHours }) {
  const each = make => ({ ordinary: make('ordinary'), towel: make('towel') })
  return calculatePairedJouleTowelGenerationHour({
    emitter: pair,
    generators: each(id => ({ kind: 'DIRECT_JOULE', generatorId: id, generationId: `${id}-generation`, groupId: 'g', service: 'HEATING', nominalPower: POWER })),
    endHour: END_HOUR,
    freshGroupRequest: 2 * (POWER + missing),
    effectiveHeatingAuthorized: true,
    groupRestartActive: restart === 1,
    previous: each(id => ({ generatorId: id, generationId: `${id}-generation`, remainingEnergy: 0, undersizedHours }))
  }).ordinary.undersizing
}

const comparable = cases.filter(item => !item.readings && item.expect !== 'refused' && !item.given.Q_rep_ecs)

describe('the warnings of a generation', () => {
  it.each(comparable)('agrees on $id', ({ given, expect: wanted }) => {
    const found = hour(given)
    expect(found.consecutiveHours).toBe(wanted.Nb_sousdim_ch)
    // The library says how things are in this hour. The specification keeps a warning that was given before.
    expect(found.shortThresholdExceeded || given.id_sousdim_court_ch_1 === 1).toBe(wanted.id_sousdim_court_ch === 1)
    expect(found.longThresholdExceeded || given.id_sousdim_long_ch_1 === 1).toBe(wanted.id_sousdim_long_ch === 1)
  })
})
