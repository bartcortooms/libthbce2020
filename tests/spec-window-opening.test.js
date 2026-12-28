// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { scenarioTime } from '../dist/method/core/calendar/conventional-calendar.js'
import { SimulationMode } from '../dist/method/core/modes/types.js'
import { computeCpr, computeModExtManualThB, computeRouvThetaOpManualThB } from '../dist/method/core/ventilation/bay-opening.js'
import { computeDhBayOpeningControl, computeThCBayOpeningControl } from '../dist/method/core/ventilation/dh-bay-opening-control.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const kelvin = celsius => celsius + 273.15
const heatingOnly = g => g.Saison_gr === 3
const cprOf = g => computeCpr(g.Hleg_deb, g.expo_BR, heatingOnly(g), g.i_occ_zone === 1)

// The hourly loop of the library multiplies the factors of Eq. 240 itself in Th-B, so only the factors are compared.
const heatingAndCoolingNeeds = g => ({
  Cpr: cprOf(g),
  Mod_ext_man: computeModExtManualThB(g.theta_ext, g.theta_op_1, g.theta_iifr, g.Aut_fr_pro === 1),
  Rouv_op_man: computeRouvThetaOpManualThB({
    thetaOpPrevC: g.theta_op_1, prevRatio: g.Rouv_op_man_1, occupied: g.i_occ_zone === 1, thetaIifrC: g.theta_iifr_plus, isHeatingSeasonWithoutCooling: heatingOnly(g)
  })
})

/** The first hours of the year hold every legal hour once. The library wants a real one. */
const endOf = g => 1 + Array.from({ length: 24 }, (_, i) => i).find(i => scenarioTime(i).hourOfDay === g.Hleg_deb)
const usages = new Map([[0.5, 1], [0.7, 2]])

function comfortOrEnergy (g) {
  const endHour = endOf(g)
  // Some independent cases have a gap for adaptive comfort in Th-C too. The library has that term in Th-D only, with otherwise the same rules.
  const summer = g.calculation === 'Th-D' || g.dtheta_conf_adapt !== 0
  const found = (summer ? computeDhBayOpeningControl : computeThCBayOpeningControl)({
    mode: summer ? SimulationMode.TH_D : SimulationMode.TH_C,
    // The library finds Pocc from the use. It has homes only.
    usage: usages.get(g.Pocc) ?? 1,
    protection: 'NONE', groupId: 'group', bayId: 'window', endHour,
    previous: { groupId: 'group', bayId: 'window', endHour: endHour - 1, interval: { lower: g.Rouv_op_man_1, upper: g.Rouv_op_man_1 } },
    previousOperative: { endHour: endHour - 1, temperature: kelvin(g.theta_op_1) },
    legalHour: g.Hleg_deb, occupied: g.i_occ_zone === 1, isHeatingSeasonWithoutCooling: heatingOnly(g),
    occupiedCoolingSetpoint: kelvin(g.theta_iifr_plus), rawComfortLimit: kelvin(g.theta_iifr_plus + g.dtheta_conf_adapt), adaptiveComfortPeriod: true,
    outdoorTemperature: kelvin(g.theta_ext), noiseZone: g.expo_BR, maximumOpeningArea: 1
  })
  return {
    Cpr: found.cpr, Mod_ext_man: found.modExt, Rouv_op_man: found.state.interval.lower,
    // The library shuts a cooled group elsewhere, and has no automatic windows.
    ...(g.management === 'manual' && g.cooled === 'no' && usages.has(g.Pocc) ? { Rouv_b: found.requestedRatioInterval.lower } : {})
  }
}

/**
 * Known differences in the readings. Each says which results they reach.
 * nights-and-absences: in Th-B the library follows Figure 62 in every occupied hour.
 * exactly-at-the-limit: the library shuts the window at the limit itself.
 * A gap for adaptive comfort in Th-B: the library has none there, and neither has the component that supplies it. Some independent cases have one.
 * start-of-opening: the library opens over 1 °C, as Figure 62 draws it, where the specification has 2 °C.
 * path-between-the-branches: it keeps the opening between the two branches, so it can close in a room that warms up and open in one that cools down.
 */
function known (g, found) {
  const night = g.calculation === 'Th-B' && g.i_occ_zone === 1 && (g.Hleg_deb <= 7 || g.Hleg_deb === 23)
  const gap = g.calculation === 'Th-B' && g.dtheta_conf_adapt !== 0
  const atLimit = Math.abs(g.theta_ext - g.theta_op_1 - 3) < 1e-9 || (g.calculation === 'Th-B' && g.theta_ext === g.theta_iifr - 1)
  const move = found.Rouv_op_man - g.Rouv_op_man_1
  const against = g.theta_op_2 <= g.theta_op_1 ? move < 0 : move > 0
  const full = g.theta_iifr_plus + g.dtheta_conf_adapt + (heatingOnly(g) ? 1 : -1)
  const opening = g.theta_op_1 > full - 2 && g.theta_op_1 < full
  return new Set([...(night || against || gap || opening ? ['Rouv_op_man', 'Rouv_b'] : []), ...(atLimit ? ['Mod_ext_man', 'Rouv_b'] : [])])
}

describe('how far a window is opened against the heat', () => {
  const { absolute, cases: all } = cases('window-opening')
  for (const { id, given, expect: wanted } of all.filter(item => !item.readings && item.expect !== 'refused')) {
    it(`agrees on ${id}`, () => {
      const found = given.calculation === 'Th-B' ? heatingAndCoolingNeeds(given) : comfortOrEnergy(given)
      const apart = known(given, found)
      for (const name of Object.keys(found).filter(key => key in wanted && !apart.has(key))) {
        expect(Math.abs(found[name] - wanted[name]), name).toBeLessThanOrEqual(absolute)
      }
    })
  }

  it('shuts the window at the limit itself, where the specification leaves it open', () => {
    const { given, expect: wanted } = all.find(item => item.id === 'th-b-one-degree-below-the-setpoint')
    expect(wanted.Mod_ext_man).toBe(1)
    expect(heatingAndCoolingNeeds(given).Mod_ext_man).toBe(0)
  })

  it('opens a shut window in a room that cools down, where the specification keeps it shut', () => {
    const { given, expect: wanted } = all.find(item => item.id === 'cooling-room-that-was-shut-stays-shut')
    expect(wanted.Rouv_op_man).toBe(0)
    expect(comfortOrEnergy({ ...given, theta_op_1: given.theta_op_1 + 0.5 }).Rouv_op_man).toBeCloseTo(0.5, 9)
  })

  it('starts to open 1 °C below the temperature of full opening, where the specification has 2 °C', () => {
    const { given } = all.find(item => item.id === 'cooling-room-that-was-shut-stays-shut')
    const full = given.theta_iifr_plus + given.dtheta_conf_adapt + (heatingOnly(given) ? 1 : -1)
    const after = below => comfortOrEnergy({ ...given, Rouv_op_man_1: 0, theta_op_1: full - below }).Rouv_op_man
    expect([1.5, 1, 0].map(after)).toEqual([0, 0, 1])
    expect(after(0.25)).toBeCloseTo(0.75, 9)
  })

  for (const id of ['refused-half-an-hour', 'refused-hour-twenty-four', 'refused-opening-above-one']) {
    it(`refuses ${id}`, () => {
      const { given, expect: wanted } = all.find(item => item.id === id)
      expect(wanted).toBe('refused')
      // The library reads the start of the hour, so it cannot see that the hour ends at 24.
      if (id === 'refused-hour-twenty-four') expect(() => cprOf({ ...given, Hleg_deb: given.Hleg })).toThrow()
      else expect(() => comfortOrEnergy(given)).toThrow()
    })
  }
})
