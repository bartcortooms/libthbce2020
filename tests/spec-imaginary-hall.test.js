// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createInternalAirState } from '../dist/method/core/ventilation/air-state.js'
import { prepareFictitiousHallTransferFromPreviousHumidity } from '../dist/method/core/ventilation/fictitious-hall.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/imaginary-hall.json', import.meta.url), 'utf8'))
const near = (got, wanted) => expect(Math.abs(got - wanted), `${got} for ${wanted}`).toBeLessThanOrEqual(absolute)
const hour = 10

/** The library wants flows that balance. One more group takes or gives what is missing: air taken from the hall does not change its mixture. */
const mix = g => {
  const total = g.q_m_hall.reduce((sum, flow) => sum + flow, 0)
  const zone = g.q_m_hall.map((flow, i) => ({ flow, theta: g.theta_i[i], omega: g.omega_i_fin[i] }))
  if (total < 0) zone.push({ flow: -total, theta: 19, omega: 0.006 })
  const groups = zone.map(({ flow }, i) => ({ groupId: `g${i}`, hallMassFlow: flow }))
  const previous = zone.map(({ omega }, i) => ({ groupId: `g${i}`, endHour: hour - 1, air: createInternalAirState(19, omega) }))
  const thermal = zone.flatMap(({ flow, theta }, i) => flow < 0 ? [{ groupId: `g${i}`, endHour: hour, temperature: theta }] : [])
  const massBalanceResidual = -groups.reduce((sum, { hallMassFlow }) => sum + hallMassFlow, 0)
  return prepareFictitiousHallTransferFromPreviousHumidity({ zoneId: 'z', hour, hall: 'fictitious', massBalanceResidual, groups }, previous, thermal)
}

describe('spec: air of the imaginary hall between the groups of a zone', () => {
  // A case with `readings` follows an option that neither the specification nor the library takes.
  for (const { id, given, expect: wanted } of cases.filter(({ expect: e, readings }) => e !== 'refused' && !readings)) {
    it(`mixes the same air on ${id}`, () => {
      const { air } = mix(given)
      near(air.temperature, wanted.theta_hall)
      near(air.humidityRatio, wanted.omega_hall)
    })
  }

  // The library answers that nothing passes, or stops when groups take air that none gives.
  for (const { id, given } of cases.filter(({ expect: e, given: g }) => e === 'refused' && g.q_m_hall.length > 1)) {
    it(`has no mixture on ${id}`, () => {
      if (given.q_m_hall.some(flow => flow > 0)) expect(() => mix(given)).toThrow(/no resolved donor/)
      else expect(mix(given).kind).toBe('no-exchange')
    })
  }
})
