// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { airUnitShares } from '../dist/method/core/thermal-model/air-unit-with-heaters.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/emitter-shares-with-an-air-unit.json', import.meta.url), 'utf8'))
const near = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute)
const shares = given => airUnitShares({
  climateZone: given.zone_climatique,
  storeys: [{ storeysAboveUnit: 0, partAM2: given.S_A, partBM2: given.S_B, bathroomsM2: given.S_SDB, outOfReachM2: given.S_hors }],
  reach: { exteriorBaseTemperatureC: -7, unitCapacityW: given.P_air, partANeedW: given.besoin_A }
})
const chosen = cases.filter(item => !item.readings)

describe('the shares of the emitters in a house with an air unit', () => {
  it.each(chosen.filter(item => item.expect !== 'refused'))('agrees on $id', ({ given, expect: wanted }) => {
    const found = shares(given)
    near(found.unit, wanted.Rat_ch_air, 'unit')
    near(found.partB, (wanted.Rat_s_B ?? 0) * (wanted.Rat_t_autre_B ?? 0), 'part B')
    near(found.bathrooms, wanted.Rat_s_SDB ?? 0, 'bathrooms')
    near(found.outOfReach, wanted.Rat_s_hors ?? 0, 'rooms out of reach')
    if ('couvre_B' in wanted) expect(found.reachesPartB).toBe(wanted.couvre_B === 1)
  })

  it.each(chosen.filter(item => item.expect === 'refused'))('refuses $id', ({ given }) => {
    expect(() => shares(given)).toThrow()
  })
})
