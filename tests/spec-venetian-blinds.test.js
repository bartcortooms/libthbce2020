// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { figure34UsageParameters } from '../dist/method/core/solar/gpm-constants.js'
import { computeAutoRprot, computeManualRprot, saisonGpmFromSeasonType } from '../dist/method/core/solar/gpm-control.js'
import { CalculationMode } from '../dist/method/utils/constants.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const MODE = { 'Th-B': CalculationMode.TH_B, 'Th-C': CalculationMode.TH_C, 'Th-D': CalculationMode.TH_D }

/** The library has the table for homes only, and one indicator of occupancy. */
const covered = g => ['1', '2'].includes(g.Usage_number) && (g.i_occ_zone === 1) === (g.i_occ_gpm === 1)

function closing (g) {
  const found = computeManualRprot({
    pmType: 'store_venitien', mode: MODE[g.calculation], usage: Number(g.Usage_number), hasSecondPM: false,
    // Eq. 176. The library wants the light on the window itself.
    etpLux: g.b_ecl_b * g.Etp_ev,
    ioccGpm: g.i_occ_gpm, saisonGpm: saisonGpmFromSeasonType(g.Saison_gr), storeIsExterior: g.side === 'outside', windSpeedMs: g.V_ventc,
    ...(g.calculation === 'Th-D' ? { adaptiveComfortPeriod: g.is_confort_adaptatif === 1 } : {})
  })
  return { partGPM: found.partGpm, Rprot1_partGPM: found.rprotOccupiedShare, Rprot1_1_partGPM: found.rprotUnoccupiedShare }
}

describe('how far venetian blinds are lowered', () => {
  const { absolute, cases: all } = cases('venetian-blinds')
  // The library follows the chosen readings for homes with manual management.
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

  it('has no automatic control for these blinds', () => {
    const { given: g } = all.find(item => item.id === 'automatic-on-a-bright-summer-day')
    const { pocc: poccZ, pderog: pderogZ } = figure34UsageParameters(Number(g.Usage_number))
    expect(() => computeAutoRprot({
      pmType: 'store_venitien', detecPres: false, hasSecondPM: false, typeHorl: 0, etpLux: g.Etp_ev, ioccZone: true, saisonGpm: saisonGpmFromSeasonType(g.Saison_gr),
      prevDayMaxOperativeC: g.Topj_1_max, prevHourOperativeC: 25, poccZ, pderogZ, eclimAutoLux: g.Eclim_auto_sv, tophLimHighC: 26, tophLimLowC: 24
    })).toThrow(/unsupported/)
  })
})
