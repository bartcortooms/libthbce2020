// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { figure34UsageParameters } from '../dist/method/core/solar/gpm-constants.js'
import { computeAutoRprot, saisonGpmFromSeasonType } from '../dist/method/core/solar/gpm-control.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const CLOCK = { none: 0, twilight: 1, 'set-times': 2 }

/**
 * The library asks for the legal hour at the START of the step, 0 to 23. The specification uses the end.
 * These cases give the library the end, so they check its condition and not which hour its caller must supply.
 */
function control (g, memory, theta = g.theta_op_1) {
  const { pocc: poccZ, pderog: pderogZ } = figure34UsageParameters(Number(g.Usage_number))
  const times = n => ({ startHour: g[`Hj_debut_${n}`], endHour: g[`Hj_fin_${n}`] })
  return computeAutoRprot({
    pmType: 'volet', detecPres: false, hasSecondPM: false, typeHorl: CLOCK[g.type_horl],
    ...(g.type_horl === 'set-times' ? { daySchedule: { winter: times(1), mid: times(2), summer: times(3) }, legalHour: g.Hleg } : {}),
    // Eq. 176. The library wants the light on the window itself.
    etpLux: g.b_ecl_b * g.Etp_ev,
    ioccZone: g.i_occ_zone === 1, saisonGpm: saisonGpmFromSeasonType(g.Saison_gr), prevDayMaxOperativeC: 20, prevHourOperativeC: theta, poccZ, pderogZ,
    eclimAutoLux: g.Eclim_auto, tophLimHighC: g.Toph_1limh_auto, tophLimLowC: g.Toph_1limb_auto, previousThermalState: memory
  })
}

/** The library keeps its own record of the branch. An hour well above or below the limits makes one. */
const remembered = g => control(g, undefined, g.branche_previous === 1 ? g.Toph_1limh_auto + 5 : g.Toph_1limb_auto - 5).thermalState

const homes = g => ['1', '2'].includes(g.Usage_number)
/** The specification counts midnight as 24, which the library does not accept as an hour. */
const midnight = g => g.type_horl === 'set-times' && g.Hleg === 0
/** The library refuses a temperature exactly at a limit where the two columns differ. The specification keeps the branch. */
const atLimit = g => g.theta_op_1 === g.Toph_1limh_auto || g.theta_op_1 === g.Toph_1limb_auto

describe('what an automatic shutter does', () => {
  const { absolute, cases: all } = cases('shutter-automation')
  // The library follows the chosen readings, apart from the three points above, and has the table for homes only.
  for (const { id, given, expect: wanted } of all.filter(item => !item.readings && item.expect !== 'refused' && homes(item.given))) {
    if (midnight(given) || atLimit(given)) continue
    it(`agrees on ${id}`, () => {
      const found = control(given, remembered(given))
      expect(found.jour).toBe(wanted.Jour_auto === 1)
      expect(Math.abs(found.rprotAutoShare - wanted.Rprot1_auto)).toBeLessThanOrEqual(absolute)
      expect(found.thermalState.limb).toBe(wanted.branche === 1 ? 'high' : 'low')
    })
  }

  for (const id of ['refused-a-day-from-0', 'refused-a-day-until-25-in-another-season', 'refused-limits-in-the-wrong-order', 'refused-negative-light']) {
    it(`refuses ${id.slice(8)}`, () => {
      const { given } = all.find(item => item.id === id)
      expect(() => control(given, undefined)).toThrow()
    })
  }

  it('refuses a temperature exactly at a limit, where the specification keeps the branch', () => {
    const { given } = all.find(item => item.id === 'exactly-at-the-upper-limit')
    expect(() => control(given, remembered(given))).toThrow(/equality/)
  })
})
