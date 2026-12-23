// The library against the test cases of the implementation-neutral specification in spec/.
// The library makes the list of flows inside its hourly calculation of a zone and does not export it. Here only the two parts that
// can be called alone are compared: air through open windows, and air that a group takes from the hall.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createConventionalExternalAirState, createExternalAirState, createInternalAirState } from '../dist/method/core/ventilation/air-state.js'
import { prepareFictitiousHallTransferFromPreviousHumidity } from '../dist/method/core/ventilation/fictitious-hall.js'
import { VentilationCalculator } from '../dist/method/core/ventilation/ventilation-calculator.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/air-entering-a-group.json', import.meta.url), 'utf8'))
const near = (got, wanted) => expect(Math.abs(got - wanted), `${got} for ${wanted}`).toBeLessThanOrEqual(absolute)
const hour = 10

const outdoors = g => (g.we < 0 ? createConventionalExternalAirState : createExternalAirState)(g.theta_ext, g.we)

/** The library starts from a volume, so the mass is converted with the library's own density. */
const throughWindows = (g, mass) => {
  const { airState: { density } } = VentilationCalculator.createNaturalOpeningStream(1, outdoors(g))
  return VentilationCalculator.createNaturalOpeningStream(mass * 3600 / density, outdoors(g))
}

/** The air of the hall is made by one other group that gives all of it. */
const fromHall = (flow, theta, omega) => {
  const at = (groupId, water) => ({ groupId, endHour: hour - 1, air: createInternalAirState(19, water) })
  const groups = [{ groupId: 'this', hallMassFlow: flow }, { groupId: 'other', hallMassFlow: -flow }]
  const donor = flow > 0 ? 'other' : 'this'
  const { receivers } = prepareFictitiousHallTransferFromPreviousHumidity({ zoneId: 'z', hour, hall: 'fictitious', massBalanceResidual: 0, groups },
    [at('this', omega), at('other', omega)], [{ groupId: donor, endHour: hour, temperature: theta }])
  return receivers.find(({ groupId }) => groupId === 'this')?.stream
}

const flows = cases.filter(({ expect: e, readings }) => e !== 'refused' && !readings).flatMap(({ id, given, expect: wanted }) => given.origin.map((origin, i) => ({
  name: `${id}, flow ${i + 1}`, origin, given, mass: given.q_m[i], theta: given.theta_o[i], omega: given.omega_o[i],
  wanted: { mass: wanted.q_entering[i], theta: wanted.theta_a[i], omega: wanted.omega_a[i] }
})))

describe('spec: air that enters a group', () => {
  for (const { name, given, mass, wanted } of flows.filter(({ origin }) => origin === 'windows')) {
    it(`lets the same air in through the windows on ${name}`, () => {
      const stream = throughWindows(given, mass)
      near(stream.massFlow, wanted.mass)
      near(stream.temperature, wanted.theta)
      near(stream.humidityRatio, wanted.omega)
    })
  }

  for (const { name, mass, theta, omega, wanted } of flows.filter(({ origin, mass: flow }) => origin === 'hall' && flow !== 0)) {
    it(`takes the same air from the hall on ${name}`, () => {
      const stream = fromHall(mass, theta, omega)
      near(stream?.massFlow ?? 0, wanted.mass)
      if (stream) {
        near(stream.temperature, wanted.theta)
        near(stream.humidityRatio, wanted.omega)
      }
    })
  }
})
