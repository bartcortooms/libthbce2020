// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { figure34UsageParameters } from '../dist/method/core/solar/gpm-constants.js'
import { computeAutoVenetianRprot, computeManualRprot, saisonGpmFromSeasonType } from '../dist/method/core/solar/gpm-control.js'
import { CalculationMode } from '../dist/method/utils/constants.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const MODE = { 'Th-B': CalculationMode.TH_B, 'Th-C': CalculationMode.TH_C, 'Th-D': CalculationMode.TH_D }

/** The library has the tables for homes and offices, and one indicator of occupancy. */
const covered = g => ['1', '2', '3'].includes(g.Usage_number) && (g.i_occ_zone === 1) === (g.i_occ_gpm === 1)

function closing (g) {
  const found = computeManualRprot({
    pmType: 'store_venitien', mode: MODE[g.calculation], usage: Number(g.Usage_number), hasSecondPM: g.second_protection === 'present',
    // Eq. 176. The library wants the light on the window itself.
    etpLux: g.b_ecl_b * g.Etp_ev,
    ioccGpm: g.i_occ_gpm, saisonGpm: saisonGpmFromSeasonType(g.Saison_gr), storeIsExterior: g.side === 'outside', windSpeedMs: g.V_ventc,
    ...(g.calculation === 'Th-D' ? { adaptiveComfortPeriod: g.is_confort_adaptatif === 1 } : {})
  })
  return { partGPM: found.partGpm, Rprot1_partGPM: found.rprotOccupiedShare, Rprot1_1_partGPM: found.rprotUnoccupiedShare }
}

describe('how far venetian blinds are lowered', () => {
  const { absolute, cases: all } = cases('venetian-blinds')
  // The library follows the chosen readings with manual management.
  for (const { id, given, expect: wanted } of all.filter(item => !item.readings && item.expect !== 'refused')) {
    if (given.management !== 'manual' || !covered(given)) continue
    it(`agrees on ${id}`, () => {
      const found = closing(given)
      for (const name of Object.keys(found)) expect(Math.abs(found[name] - wanted[name]), name).toBeLessThanOrEqual(absolute)
    })
  }

  for (const id of ['refused-negative-light', 'refused-negative-wind', 'refused-occupation-2']) {
    it(`refuses ${id.slice(8)}`, () => {
      const { given } = all.find(item => item.id === id)
      expect(() => closing(given)).toThrow()
    })
  }

  // The clock of the control is given as day or night. Set times that never hold make it night in any light.
  const never = Object.fromEntries(['winter', 'mid', 'summer'].map(season => [season, { startHour: 2, endHour: 2 }]))
  const automatic = g => {
    const { pocc: poccZ, pderog: pderogZ } = figure34UsageParameters(Number(g.Usage_number))
    const found = computeAutoVenetianRprot({
      usage: Number(g.Usage_number), ...(g.Jour_auto === 1 ? { typeHorl: 0 } : { typeHorl: 2, daySchedule: never, legalHour: 5 }),
      etpLux: g.b_ecl_b * g.Etp_ev, ioccZone: g.i_occ_zone === 1, saisonGpm: saisonGpmFromSeasonType(g.Saison_gr), storeIsExterior: g.side === 'outside', windSpeedMs: g.V_ventc,
      poccZ, pderogZ, eclimAutoLux: g.Eclim_auto_sv, vventlimAutoMs: g.Vventlim_auto_sv,
      ...(g.calculation === 'Th-D' ? { adaptiveComfortPeriod: g.is_confort_adaptatif === 1 } : {})
    })
    return { partGPM: found.partGpm, Rprot1_partGPM: found.rprotDerogationShare, Rprot1_1_partGPM: found.rprotAutoShare }
  }
  /**
   * AMB-219: where people overrule the control, the library takes night from the light (`the-light`), and the specification from the clock.
   * The two differ in the dark while the clock says day, and in daylight while it says night.
   */
  const byLight = readings => !readings || (Object.keys(readings).length === 1 && readings['day-of-an-overruled-window'] === 'the-light')
  const differs = g => g.i_occ_zone === 1 && (g.b_ecl_b * g.Etp_ev > 0) !== (g.Jour_auto === 1)
  const managed = all.filter(({ given, expect: wanted, readings }) => byLight(readings) && wanted !== 'refused' && given.management === 'automatic' && covered(given))
  it('has cases for an automatic control', () => { expect(managed.length).toBeGreaterThan(5) })
  it('has a case in which light and clock disagree', () => { expect(managed.some(({ given, readings }) => readings && differs(given))).toBe(true) })
  for (const { id, given, expect: wanted, readings } of managed) {
    it(`agrees on ${id}`, () => {
      const found = automatic(given), other = !readings && differs(given) ? ['Rprot1_partGPM'] : []
      for (const name of Object.keys(found).filter(key => !other.includes(key))) expect(Math.abs(found[name] - wanted[name]), name).toBeLessThanOrEqual(absolute)
    })
  }
})
