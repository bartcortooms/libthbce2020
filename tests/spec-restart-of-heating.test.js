// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateThCCoolingRelaunch, calculateThCHeatingRelaunch, residentialThCScenario } from '../dist/method/simulation/thc-hourly-controls.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/restart-of-heating.json', import.meta.url), 'utf8'))
const HEATING = { 1: 'FIXED_CLOCK', 2: 'CLOCK_WITH_ROOM_CONTROL', 3: 'OPTIMIZER' }
const COOLING = { 1: 'FIXED_CLOCK', 2: 'CLOCK_WITH_ROOM_CONTROL', 3: 'NO_CLOCK' }

const year = Array.from({ length: 8760 }, (_, iteration) => residentialThCScenario(iteration).selector)

/** The seven values in the order of their hours. */
const inOrder = (g, values) => values.map((_, i) => values[g.n_ahead.indexOf(i)])

/** The library accepts only what the scenario of homes has at a real hour. This finds such an hour, or nothing. */
function endHourOf (selectors) {
  const start = year.findIndex((_, i) => i + 7 <= year.length && selectors.every((value, n) => year[i + n] === value))
  return start < 0 ? undefined : start + 1
}

/** The library has one function for each use and the setpoints of homes, 19 and 26 °C. A part that it cannot take is left out. */
function library (g) {
  const found = {}
  const [heat, cool] = [inOrder(g, g.p_ch), inOrder(g, g.p_fr)]
  const [heatHour, coolHour] = [endHourOf(heat), endHourOf(cool)]
  if (heatHour && g.theta_iich_plus === 19) {
    found.heating = calculateThCHeatingRelaunch({
      endHour: heatHour, programming: { kind: HEATING[g.Type_pgrm_ch], exteriorBaseTemperature: g.theta_base_ext },
      effectiveHeatingAuthorized: g.Aut_ch_eff === 1, outdoorTemperature: g.theta_ext,
      previous: { endHour: heatHour - 1, target: g.theta_iich_relance_1 }, scenarioLookahead: heat
    })
  }
  if (coolHour && g.theta_iifr_plus === 26) {
    found.cooling = calculateThCCoolingRelaunch({
      endHour: coolHour, programming: { kind: COOLING[g.Type_pgrm_fr] }, effectiveCoolingAuthorized: g.Aut_fr_eff === 1,
      previous: { endHour: coolHour - 1, target: g.theta_iifr_relance_1 }, scenarioLookahead: cool
    })
  }
  return found
}

describe('the restart of heating and cooling before people come back', () => {
  // The library follows the chosen reading of every ambiguity, so it is not compared with the others.
  const compared = cases.filter(item => !item.readings && item.expect !== 'refused')
    .map(item => ({ ...item, found: library(item.given) })).filter(({ found }) => found.heating || found.cooling)

  it('compares enough cases of each use', () => {
    expect(compared.filter(({ found }) => found.heating).length).toBeGreaterThan(40)
    expect(compared.filter(({ found }) => found.cooling).length).toBeGreaterThan(40)
  })

  for (const { id, expect: wanted, intermediate, found: { heating, cooling } } of compared) {
    it(`agrees on ${id}`, () => {
      // The reader's cases state a part of the results.
      const same = (value, result) => result === undefined || expect(Math.abs(value - result)).toBeLessThan(absolute)
      if (heating) {
        same(heating.target, wanted.theta_iich_relance)
        same(heating.duration, intermediate?.Dt_relance_ch)
      }
      if (cooling) {
        same(cooling.target, wanted.theta_iifr_relance)
        same(cooling.duration, intermediate?.Dt_relance_fr)
      }
      if (heating && cooling && wanted.i_relance !== undefined) expect(heating.active || cooling.active).toBe(wanted.i_relance === 1)
    })
  }
})
