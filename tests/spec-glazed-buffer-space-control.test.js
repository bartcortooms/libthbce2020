// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateSolarizedBufferHour, prepareSolarizedBuffer } from '../dist/method/core/building/solarized-buffer.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const seasons = { HEATING: 1, MID: 2, COOLING: 3, MIXED: 4 }

/** The library decides on blinds and openings in the same function as the heat balance. The space itself does not matter here and has round numbers. */
function played (g) {
  const ids = g.theta_op_1.map((_, i) => `group-${i}`)
  const start = {
    origin: 'test',
    previousGroupOperativeC: Object.fromEntries(ids.map((id, i) => [id, g.theta_op_1[i]])),
    previousReferenceC: g.theta_et_regul_previous,
    previousProtectionRatio: 0,
    previousRequestedOpeningRatio: 0
  }
  const prepared = prepareSolarizedBuffer({
    id: 'space',
    floorAreaM2: 10,
    floorUValueWPerM2K: 1,
    planes: g.Etp_ev.map((_, i) => ({
      id: `plane-${i}`,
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
    })),
    linkedGroupIds: ids,
    interfaceIds: ['interface'],
    protection: { location: { none: 'NONE', inside: 'INTERIOR', outside: 'EXTERIOR' }[g.blinds], windLimitMetersPerSecond: g.V_ventc_lim },
    stackHeightM: 0,
    baseAirflow: { kind: 'SOURCE_1_M3_PER_H_M2' },
    nightEligibleOpeningFraction: g.Part_ouv_et_inocc,
    startupByMode: { TH_B: start, TH_C: start, TH_D: start }
  }, ids.map(groupId => ({ groupId, wattsPerKelvin: 10 })))
  return calculateSolarizedBufferHour(prepared, {
    endHour: 2,
    legalHour: g.Hleg_deb,
    exteriorTemperatureC: g.theta_ext,
    localWindMetersPerSecond: g.V_ventc,
    groups: ids.map((groupId, i) => ({
      groupId,
      previousEndHour: 1,
      previousAirTemperatureC: 50,
      previousOperativeTemperatureC: g.theta_op_1[i],
      occupied: g.i_occ_zone[i] === 1,
      residentialOrAccommodation: g.i_hebergement[i] === 1,
      heatingAuthorized: g.Aut_ch_pro[i] === 1,
      coolingAuthorized: g.Aut_fr_pro[i] === 1
    })),
    planes: g.Etp_ev.map((lux, i) => ({ planeId: `plane-${i}`, directWattsPerM2: 0, diffuseWattsPerM2: 0, reflectedWattsPerM2: 0, illuminanceLux: lux })),
    previous: {
      bufferId: 'space',
      mode: 'TH_B',
      endHour: 1,
      airTemperatureC: g.theta_et_previous,
      referenceTemperatureC: g.theta_et_regul_previous,
      protectionRatio: g.Rprot_et_previous,
      requestedOpeningRatio: g.Rouv_et_req_previous,
      keptOpeningRatio: g.Rouv_veille_previous,
      wasEmpty: g.i_occ_zone_previous.every(one => one === 0),
      origin: 'test'
    }
  })
}

const asleep = g => g.i_hebergement.every(one => one === 1) && (g.Hleg_deb >= 22 || g.Hleg_deb < 7)
/** The option that the library follows where it is not the one that the specification chooses (AMB-072). A share of 1 makes both the same. */
const library = { 'share-open-at-night': 'all' }

describe('blinds and openings of a glazed space', () => {
  const { absolute, cases: all } = cases('glazed-buffer-space-control')
  const answered = all.filter(item => !item.readings && item.expect !== 'refused')
  const near = (value, wanted) => expect(Math.abs(value - wanted)).toBeLessThanOrEqual(absolute)
  /** Compares what the case states. A case of the independent reader states only what it is about. */
  const compare = (found, wanted) => {
    const values = {
      Saison_et: seasons[found.season],
      theta_et_regul: found.referenceTemperatureC,
      Rprot_et: found.next.protectionRatio,
      Aut_ouv_et: Number(found.openingAuthorized),
      i_per_sommeil: Number(found.sleeping),
      Rouv_et_req: found.next.requestedOpeningRatio,
      Rouv_et_eff: found.effectiveOpeningRatio
    }
    for (const name of Object.keys(values).filter(name => name in wanted)) near(values[name], wanted[name])
  }

  for (const { id, given, expect: wanted } of answered) {
    it(`agrees on the season, the temperature and the blinds of ${id}`, () => {
      const { Saison_et, theta_et_regul, Rprot_et, Aut_ouv_et } = wanted
      compare(played(given), Object.fromEntries(Object.entries({ Saison_et, theta_et_regul, Rprot_et, Aut_ouv_et }).filter(([, value]) => value !== undefined)))
    })
  }
  for (const { id, given, expect: wanted } of answered) {
    const awake = !asleep(given)
    it(`agrees on the openings of ${id}`, () => {
      const found = played(given)
      compare(found, awake ? wanted : Object.fromEntries(Object.entries(wanted).filter(([name]) => name !== 'Rouv_et_eff')))
      if (!awake && 'Rouv_et_eff' in wanted) near(given.Part_ouv_et_inocc * found.effectiveOpeningRatio, wanted.Rouv_et_eff)
    })
  }
  const follows = readings => Object.entries(readings).every(([reading, option]) => library[reading] === option) &&
    Object.keys(readings).length === Object.keys(library).length
  for (const { id, given, expect: wanted } of all.filter(item => item.readings && follows(item.readings))) {
    it(`agrees in full where the case follows the same options: ${id}`, () => compare(played(given), wanted))
  }
})
