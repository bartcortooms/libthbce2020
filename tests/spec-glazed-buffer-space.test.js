// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateSolarizedBufferHour, prepareSolarizedBuffer } from '../dist/method/core/building/solarized-buffer.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))

/**
 * The library decides itself how far blinds and walls are open, in the same function. So the case is played while people sleep, when the library
 * keeps the opening of the previous hour, and beside an occupied room at 29 °C in the heating season, when it keeps the blinds. That works
 * as long as the space itself is below 30 °C.
 */
const start = { origin: 'test', previousGroupOperativeC: { group: 29 }, previousReferenceC: 29, previousProtectionRatio: 0, previousRequestedOpeningRatio: 0 }
const reachable = g => g.theta_et_previous < 30 || g.Rprot_et === 1

function played (g) {
  const prepared = prepareSolarizedBuffer({
    id: 'space',
    floorAreaM2: g.A_et,
    floorUValueWPerM2K: g.U_et_pb,
    planes: g.A_ue.map((area, i) => ({
      id: `plane-${i}`,
      areaM2: area,
      uValueWPerM2K: g.U_ue[i],
      inclinationDegrees: 90,
      azimuthDegrees: 0,
      solarUnprotected: g.S_we_sp[i],
      solarProtected: g.S_we_ap[i],
      lightUnprotected: g.T_le_sp[i],
      lightProtected: g.T_le_ap[i],
      maximumOpeningRatio: g.Rouv_max[i],
      environment: {}
    })),
    linkedGroupIds: ['group'],
    interfaceIds: ['interface'],
    protection: { location: 'INTERIOR', windLimitMetersPerSecond: 10 },
    stackHeightM: g.Httf_et,
    baseAirflow: { kind: 'DECLARED', cubicMetersPerHour: g.Q_v_et_base },
    nightEligibleOpeningFraction: 1,
    startupByMode: { TH_B: start, TH_C: start, TH_D: start }
  }, [{ groupId: 'group', wattsPerKelvin: g.H_et_th_int_eq }])
  return calculateSolarizedBufferHour(prepared, {
    endHour: 2,
    legalHour: 2,
    exteriorTemperatureC: g.theta_ext,
    localWindMetersPerSecond: g.V_ventc,
    groups: [{
      groupId: 'group',
      previousEndHour: 1,
      previousAirTemperatureC: g.theta_i_eq,
      previousOperativeTemperatureC: 29,
      occupied: true,
      residentialOrAccommodation: true,
      heatingAuthorized: true,
      coolingAuthorized: false
    }],
    planes: g.A_ue.map((_, i) => ({
      planeId: `plane-${i}`, directWattsPerM2: g.Drp_ev[i], diffuseWattsPerM2: g.Dfp_ev[i], reflectedWattsPerM2: g.Rrp_ev[i], illuminanceLux: 1
    })),
    previous: {
      bufferId: 'space',
      mode: 'TH_B',
      endHour: 1,
      airTemperatureC: g.theta_et_previous,
      referenceTemperatureC: 29,
      protectionRatio: g.Rprot_et,
      requestedOpeningRatio: g.Rouv_et_eff,
      origin: 'test'
    }
  })
}

describe('the hourly balance of a glazed space', () => {
  const { absolute, cases: all } = cases('glazed-buffer-space')
  const answered = all.filter(item => !item.readings && item.expect !== 'refused' && reachable(item.given))
  for (const { id, given, expect: wanted } of answered.filter(item => item.given.theta_ext !== item.given.theta_i_eq)) {
    it(`agrees on ${id}`, () => {
      const found = played(given)
      const near = (value, name) => expect(Math.abs(value - wanted[name]), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted[name])))
      near(found.next.airTemperatureC, 'theta_et')
      near(found.thermalFactor, 'b_therm')
      near(found.solarFactor, 'b_solaire')
      near(found.lightFactor, 'b_ecl')
      near(found.openingAirflowCubicMetersPerHour, 'Q_v_surv_ouv')
      near(found.airflowCubicMetersPerHour, 'Q_v_et_ent')
    })
  }
  it('stops when it is as warm outdoors as indoors, where the specification goes on', () => {
    const { given } = cases('glazed-buffer-space').cases.find(item => item.id === 'as-warm-outdoors')
    expect(() => played({ ...given, theta_et_previous: 29 })).toThrow(/Eq126 undefined/)
  })
})
