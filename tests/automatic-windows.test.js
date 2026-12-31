// Windows that a control opens against the heat, in the DH of offices (Annexe III §5.13.3.1.3, Eqs. 246 and 247).
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { areAutomaticOpeningSettings, automaticBayOpening } from '../dist/method/core/ventilation/automatic-bay-opening.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/window-opening.json', import.meta.url), 'utf8'))
const automatic = cases.filter(({ given: g, readings, expect: wanted }) => g.management === 'automatic' && g.settings === 'default' && g.cooled === 'no' &&
  g.calculation !== 'Th-B' && !readings && wanted !== 'refused')

/** Known differences, as for windows opened by hand: the opening width of 1 °C (AMB-217), the way between the two branches of Figure 62, and shut at exactly the limit (AMB-162). */
function known (g, ratio) {
  const full = g.theta_iifr_plus + (g.Saison_gr === 3 ? 1 : -1), move = ratio - g.Rouv_op_auto_1
  const atLimit = Math.abs(g.theta_ext - g.theta_op_1 + 2) < 1e-9
  return atLimit || (g.theta_op_1 > full - 2 && g.theta_op_1 < full) || (g.theta_op_2 <= g.theta_op_1 ? move < 0 : move > 0)
}
const settingsOf = g => g.settings === 'own' ? { shutAtC: g.own_fer2, shutsBelowC: g.own_fer1, opensAboveC: g.own_ouv1, openAtC: g.own_ouv2,
  outdoorShutAtC: g.own_seuil_bas, outdoorOpenAtC: g.own_seuil_haut, outdoorColderByK: g.own_dtheta_ext_int } : undefined
const calculate = (g, wanted) => automaticBayOpening({
  previousRatio: g.Rouv_op_auto_1, operativeC: g.theta_op_1, outdoorC: g.theta_ext, occupiedCoolingSetpointC: g.theta_iifr_plus,
  isHeatingSeasonWithoutCooling: g.Saison_gr === 3, settings: settingsOf(g), occupied: g.i_occ_zone === 1, reachableShare: g.Pocc,
  byHand: g.i_occ_zone * g.Pocc * wanted.Cpr * wanted.Mod_ext_man * wanted.Rouv_op_man
})

describe('against the cases of the specification', () => {
  const compared = automatic.filter(({ given, expect: wanted }) => !known(given, calculate(given, wanted).ratio))
  it('has cases that no known difference reaches', () => expect([compared.length, automatic.length]).toEqual([8, 28]))
  for (const { id, given, expect: wanted } of compared) {
    it(id, () => {
      const { ratio, opening } = calculate(given, wanted)
      expect(Math.abs(ratio - wanted.Rouv_op_auto)).toBeLessThanOrEqual(absolute)
      expect(Math.abs(opening - wanted.Rouv_b)).toBeLessThanOrEqual(absolute)
    })
  }
})

describe('with settings of their own (AMB-584), against the cases of the specification', () => {
  const own = cases.filter(({ given: g, readings }) => g.management === 'automatic' && g.settings === 'own' && g.calculation !== 'Th-B' && !readings)
  // Shut at exactly the limit (AMB-162), here with the limit of the window.
  const compared = own.filter(({ given: g }) => g.cooled === 'no' && Math.abs(g.theta_ext - g.theta_op_1 + g.own_dtheta_ext_int) > 1e-9)
  it('takes and refuses the same settings', () => {
    expect(own.map(({ given }) => areAutomaticOpeningSettings(settingsOf(given)))).toEqual(own.map(({ expect: wanted }) => wanted !== 'refused'))
  })
  for (const { id, given, expect: wanted } of compared.filter(({ expect: wanted }) => wanted !== 'refused')) {
    it(id, () => {
      const { ratio, opening } = calculate(given, wanted)
      expect(Math.abs(ratio - wanted.Rouv_op_auto)).toBeLessThanOrEqual(absolute)
      expect(Math.abs(opening - wanted.Rouv_b)).toBeLessThanOrEqual(absolute)
    })
  }
})

describe('by hand', () => {
  // Offices: half of the windows are within reach. In summer a window opens from 24 to 25 °C and shuts from 23 to 22 °C.
  const hour = { previousRatio: 0, operativeC: 24.5, outdoorC: 14, occupiedCoolingSetpointC: 26, isHeatingSeasonWithoutCooling: false, occupied: false, reachableShare: 0.5, byHand: 0 }
  it('opens in an empty room at night', () => {
    // Half open by the room, and (14 − 10) / 8 = half by the air outdoors.
    expect(automaticBayOpening(hour)).toEqual({ ratio: 0.5, opening: 0.25 })
  })
  it('leaves a quarter to the people who are there', () => {
    expect(automaticBayOpening({ ...hour, occupied: true, byHand: 0.4 }).opening).toBeCloseTo(0.25 * 0.4 + 0.75 * 0.25, 12)
  })
  it('stays as it was between the two lines, and shuts below them', () => {
    const at = operativeC => automaticBayOpening({ ...hour, previousRatio: 1, operativeC }).ratio
    expect([23.5, 23, 22.5, 22].map(at)).toEqual([1, 1, 0.5, 0])
  })
  it('stays shut while it is less than 2 °C colder outdoors, or at most 10 °C', () => {
    const at = outdoorC => automaticBayOpening({ ...hour, operativeC: 26, outdoorC }).opening
    expect([10, 18, 23.9, 24, 30].map(at)).toEqual([0, 1, 1, 0, 0])
  })
})
