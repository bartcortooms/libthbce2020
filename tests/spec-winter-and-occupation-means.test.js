// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { IndicativeAirflowAccumulator } from '../dist/method/simulation/indicative-airflow.js'
import { WinterEnvelopeLossAccumulator } from '../dist/method/simulation/winter-envelope-losses.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/winter-and-occupation-means.json', import.meta.url), 'utf8'))
const close = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted)))
const asked = cases.filter(({ expect: wanted, readings }) => !readings && wanted !== 'refused')
const YEAR = 8760
const WINTER = 1416
const SPECIFIC_HEAT = 1006
const none = { upperOpaqueWPerK: 0, verticalOpaqueWPerK: 0, lowerOpaqueWPerK: 0, linearBridgesWPerK: 0 }
const winterHours = g => g.IMOIS.flatMap((month, i) => month <= 2 ? [i] : [])

/** The library wants every hour of January and February, so the winter hours of the case come back equally often. */
function winter (g) {
  const hours = winterHours(g)
  const sums = new WinterEnvelopeLossAccumulator([{ groupId: 'g', zoneId: 'z' }])
  for (let hour = 0; hour < WINTER; hour++) {
    const i = hours[hour % hours.length]
    // The library starts from the mass of air in kg/s.
    sums.recordCompletedHour(hour, [{ groupId: 'g', static: none, hgesWPerK: g.H_TH_b[i], hventWPerK: g.H_vent[i], defectMassFlowsKgPerS: [g.H_v_def[i] / SPECIFIC_HEAT] }], 3600)
  }
  return sums.report().zones[0]
}

/** The hours of the case come back equally often, and an empty zone fills the rest of the year. */
function occupied (g) {
  const count = g.IMOIS.length
  const means = new IndicativeAirflowAccumulator([{ groupId: 'g', zoneId: 'z' }])
  for (let hour = 0; hour < YEAR; hour++) {
    const i = hour % count
    means.recordCompletedHour(hour, [{
      groupId: 'g',
      zoneId: 'z',
      occupied: hour < YEAR - YEAR % count && g.i_occ_zone[i] === 1,
      defectEntering: g.Q_v_def_entr[i],
      defectLeaving: g.Q_v_def_sort[i],
      inletEntering: g.Q_v_EA_entr[i],
      inletLeaving: g.Q_v_EA_sort[i],
      specificEntering: g.q_spec_souffle[i],
      specificLeaving: g.q_spec_repris[i]
    }], 3600)
  }
  return means.report().groups[0]
}

describe('the winter losses and the air flows in use of a group', () => {
  const evenly = asked.filter(({ given }) => WINTER % winterHours(given).length === 0)
  it('compares most of the cases', () => {
    expect(asked.length).toBeGreaterThan(30)
    expect(evenly.length).toBeGreaterThan(20)
  })

  for (const { id, given, expect: wanted } of evenly) {
    it(`agrees on the losses in ${id}`, () => {
      const found = winter(given)
      // A case of the independent reader gives only what the reader worked out.
      if ('H_ges_hiver_gr' in wanted) close(found.winterBays.meanWPerK, wanted.H_ges_hiver_gr, 'H_ges_hiver_gr')
      if ('H_vent_hiver_gr' in wanted) close(found.winterSpecificVentilation.meanWPerK, wanted.H_vent_hiver_gr, 'H_vent_hiver_gr')
      if ('H_v_def_hiver' in wanted) close(found.winterDefects.meanWPerK, wanted.H_v_def_hiver, 'H_v_def_hiver')
    })
  }

  for (const { id, given, expect: wanted } of asked) {
    if (!('Q_v_def_entr_moy' in wanted)) continue
    it(`agrees on the air in ${id}`, () => {
      const found = occupied(given)
      if (!given.i_occ_zone.includes(1)) {
        // The library says that there is no hour to report, where the specification has the convention 0.
        expect(found.defectEntering.status).toBe('unavailable')
        return
      }
      close(found.defectEntering.meanM3PerH, wanted.Q_v_def_entr_moy, 'Q_v_def_entr_moy')
      close(found.defectLeaving.meanM3PerH, wanted.Q_v_def_sort_moy, 'Q_v_def_sort_moy')
      close(found.inletEntering.meanM3PerH, wanted.Q_v_EA_entr_moy, 'Q_v_EA_entr_moy')
      close(found.inletLeaving.meanM3PerH, wanted.Q_v_EA_sort_moy, 'Q_v_EA_sort_moy')
      close(found.specificEntering.meanM3PerH, wanted.Q_v_spec_entr_moy, 'Q_v_spec_entr_moy')
      close(found.specificLeaving.meanM3PerH, wanted.Q_v_spec_sort_moy, 'Q_v_spec_sort_moy')
    })
  }
})
