// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { computeDhManualShutterRprot } from '../dist/method/core/solar/dh-manual-shutter.js'
import { figure34UsageParameters, TOPJ1_LIM_MANU_C } from '../dist/method/core/solar/gpm-constants.js'
import { computeAutoRprot, computeManualRprot, saisonGpmFromSeasonType } from '../dist/method/core/solar/gpm-control.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))

const adaptive = g => g.calculation === 'Th-D' && g.is_confort_adaptatif === 1

/** The library has the tables for homes and offices. By hand it has Table 34 for homes only, without a second protection. */
const covered = g => ['1', '2', '3'].includes(g.Usage_number) && (g.Usage_number !== '3' || !adaptive(g)) && (g.i_occ_zone === 1) === (g.i_occ_gpm === 1) &&
  (!adaptive(g) || g.Topj_1_max < TOPJ1_LIM_MANU_C || g.management === 'automatic' ||
    g.second_protection === 'absent')

function closing (g) {
  const { pocc: poccZ, pderog: pderogZ } = figure34UsageParameters(Number(g.Usage_number))
  const common = {
    pmType: g.protection === 'shutter' ? 'volet' : 'store_enroulable', usage: Number(g.Usage_number), hasSecondPM: g.second_protection === 'present',
    // Eq. 176. The library wants the light on the window itself.
    etpLux: g.b_ecl_b * g.Etp_ev,
    saisonGpm: saisonGpmFromSeasonType(g.Saison_gr), prevDayMaxOperativeC: g.Topj_1_max,
    windSpeedMs: g.V_ventc, storeIsExterior: g.side === 'outside', poccZ
  }
  if (g.management === 'automatic') {
    // A clock that says day or night as the case does. The light and temperature limits only move the automatic share, which the case gives.
    const day = { startHour: 1, endHour: g.Jour_auto === 1 ? 24 : 2 }
    const found = computeAutoRprot({
      ...common, detecPres: g.presence_detector === 'present', typeHorl: 2, daySchedule: { winter: day, mid: day, summer: day }, legalHour: 12,
      ioccZone: g.i_occ_zone === 1, prevHourOperativeC: 30, pderogZ, eclimAutoLux: 1000, tophLimHighC: 26, tophLimLowC: 24, vventlimAutoMs: g.Vventlim_auto,
      ...(g.calculation === 'Th-D' ? { adaptiveComfortPeriod: adaptive(g) } : {})
    })
    return { partGPM: found.partGpm, Rprot1_partGPM: found.rprotDerogationShare }
  }
  const found = adaptive(g) && g.second_protection === 'absent'
    ? computeDhManualShutterRprot({
      mode: 'TH_D', usage: Number(g.Usage_number), pmType: common.pmType, gpmControl: 'manual', pmMotorized: g.drive === 'motor', hasSecondPM: false,
      storeIsExterior: common.storeIsExterior, windSpeedMs: common.windSpeedMs,
      etpLux: common.etpLux, ioccGpm: g.i_occ_gpm, saisonGpm: common.saisonGpm, adaptiveComfortPeriod: true, previousDayMaxOperativeC: g.Topj_1_max
    })
    : computeManualRprot({ ...common, motorized: g.drive === 'motor', ioccGpm: g.i_occ_gpm })
  return {
    partGPM: found.partGpm, Rprot1_1_partGPM: found.rprotUnoccupiedShare,
    // In an empty zone the library leaves a ratio in the share that has no windows. The specification has 0 there.
    ...(g.i_occ_zone === 1 ? { Rprot1_partGPM: found.rprotOccupiedShare } : {})
  }
}

/**
 * AMB-219: where people overrule an automatic control, the library takes night from the light (`the-light`), and the specification from the clock.
 * The two differ in the dark while the clock says day, and in daylight while it says night.
 */
const byLight = readings => !readings || (Object.keys(readings).length === 1 && readings['day-of-an-overruled-window'] === 'the-light')
const differs = g => g.management === 'automatic' && g.i_occ_zone === 1 && (g.b_ecl_b * g.Etp_ev > 0) !== (g.Jour_auto === 1)

describe('how far shutters and roller blinds are closed', () => {
  const { absolute, cases: all } = cases('shutter-closing')
  // The library follows the chosen readings where it has the tables, but for the one above.
  for (const { id, given, expect: wanted, readings } of all.filter(item => byLight(item.readings))) {
    if (wanted === 'refused') continue
    if (!covered(given)) continue
    it(`agrees on ${id}`, () => {
      const found = closing(given)
      const other = !readings && differs(given) ? ['Rprot1_partGPM'] : []
      for (const name of Object.keys(found).filter(key => key in wanted && !other.includes(key))) expect(Math.abs(found[name] - wanted[name]), name).toBeLessThanOrEqual(absolute)
    })
  }

  it('has cases for an office', () => {
    const office = all.filter(({ given, expect: wanted }) => wanted !== 'refused' && given.Usage_number === '3' && covered(given))
    expect(office.length).toBeGreaterThan(2)
  })

  it('has cases in which light and clock disagree', () => {
    expect(all.filter(({ given, expect: wanted, readings }) => readings && byLight(readings) && wanted !== 'refused' && covered(given) && differs(given)).length).toBeGreaterThan(2)
  })

  for (const id of ['refused-negative-light', 'refused-negative-wind']) {
    it(`refuses ${id}`, () => {
      const { given } = all.find(item => item.id === id)
      expect(() => closing({ ...given, protection: 'roller-blind' })).toThrow()
    })
  }
})
