// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateSolarizedBufferHour, prepareSolarizedBuffer, sourceSolarizedBufferStart } from '../dist/method/core/building/solarized-buffer.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))

/**
 * The library does this inside its glazed buffer space and receives the conductance of each group already added up. So this adds the three
 * kinds of element, which is Eq. 106 and is not tested here, and gives the space one plain wall without sun, wind or shutters. The first hour
 * of the library always has 19 °C, so the case is played in the second.
 */
function played (g) {
  const ids = g.theta_i_fin.map((_, i) => `group-${i}`)
  const start = {
    origin: 'test',
    previousGroupOperativeC: Object.fromEntries(ids.map(id => [id, 19])),
    previousReferenceC: 19,
    previousProtectionRatio: 0,
    previousRequestedOpeningRatio: 0
  }
  const prepared = prepareSolarizedBuffer({
    id: 'space',
    floorAreaM2: 10,
    floorUValueWPerM2K: 0.3,
    planes: [{
      id: 'plane',
      areaM2: 10,
      uValueWPerM2K: 2,
      inclinationDegrees: 90,
      azimuthDegrees: 0,
      solarUnprotected: 0,
      solarProtected: 0,
      lightUnprotected: 0,
      lightProtected: 0,
      maximumOpeningRatio: 0,
      environment: {}
    }],
    linkedGroupIds: ids,
    interfaceIds: ['interface'],
    protection: { location: 'NONE', windLimitMetersPerSecond: 0 },
    stackHeightM: 0,
    baseAirflow: { kind: 'SOURCE_1_M3_PER_H_M2' },
    nightEligibleOpeningFraction: 0,
    startupByMode: { TH_B: start, TH_C: start, TH_D: start }
  }, ids.map((groupId, i) => ({ groupId, wattsPerKelvin: g.H_ges_set[i] + g.H_Th_set_op[i] + g.H_Th_set_pt[i] })))
  const hour = (previous, temperatures) => calculateSolarizedBufferHour(prepared, {
    endHour: previous.endHour + 1,
    legalHour: 12,
    exteriorTemperatureC: 5,
    localWindMetersPerSecond: 0,
    groups: ids.map((groupId, i) => ({
      groupId,
      previousEndHour: previous.endHour,
      previousAirTemperatureC: temperatures[i],
      previousOperativeTemperatureC: 19,
      occupied: true,
      residentialOrAccommodation: true,
      heatingAuthorized: true,
      coolingAuthorized: false
    })),
    planes: [{ planeId: 'plane', directWattsPerM2: 0, diffuseWattsPerM2: 0, reflectedWattsPerM2: 0, illuminanceLux: 0 }],
    previous
  })
  const first = hour(sourceSolarizedBufferStart(prepared, 'TH_B'), ids.map(() => 19))
  return { total: prepared.originalInteriorWattsPerKelvin, temperature: hour(first.next, g.theta_i_fin).equivalentGroupAirC }
}

describe('the heated rooms beside a buffer space', () => {
  const { absolute, cases: all } = cases('buffer-space-heated-side')
  for (const { id, given, expect: wanted } of all.filter(item => !item.readings && item.expect !== 'refused')) {
    it(`agrees on ${id}`, () => {
      const { total, temperature } = played(given)
      expect(Math.abs(total - wanted.H_et_th_int_eq)).toBeLessThanOrEqual(absolute * Math.max(1, wanted.H_et_th_int_eq))
      expect(Math.abs(temperature - wanted.theta_i_eq)).toBeLessThanOrEqual(absolute * Math.max(1, wanted.theta_i_eq))
    })
  }
})
