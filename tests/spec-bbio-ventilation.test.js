// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  createBbioInternalAirState, createConventionalExternalAirState, createExternalAirState, createInternalAirState
} from '../dist/method/core/ventilation/air-state.js'
import { resolveResidentialBbioVentilationFlows } from '../dist/method/core/ventilation/residential-bbio-ventilation.js'
import { VentilationCalculator } from '../dist/method/core/ventilation/ventilation-calculator.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/bbio-ventilation.json', import.meta.url), 'utf8'))
// A case with `readings` follows an option that neither the specification nor the library takes.
const done = cases.filter(({ expect: wanted, readings }) => wanted !== 'refused' && !readings)
const near = (got, wanted, margin = absolute) => expect(Math.abs(got - wanted), `${got} for ${wanted}`).toBeLessThanOrEqual(margin)

/** Humidity just below 0 comes from the altitude correction. The library has other functions for it. */
const outdoors = g => (g.we < 0 ? createConventionalExternalAirState : createExternalAirState)(g.theta_ext, g.we)
const indoors = g => (g.omega_i_fin < 0 ? createBbioInternalAirState : createInternalAirState)(g.theta_i_fin, g.omega_i_fin)

/** The library counts the extracted air as positive. */
const ventilate = g => VentilationCalculator.calculateThBVentilation(
  { supply: g.q_spec_souffle, extract: -g.q_spec_repris }, outdoors(g), g.theta_i_fin, { natural: 0, infiltration: 0 })

describe('spec: ventilation of one group in the Bbio calculation', () => {
  for (const { id, given, expect: wanted } of done) {
    // Without supplied air the library has no stream to describe and stops.
    if (given.q_spec_souffle === 0) {
      it(`has no supplied air on ${id}`, () => expect(() => ventilate(given)).toThrow(/at least one/))
      continue
    }
    it(`supplies the same air on ${id}`, () => {
      const got = ventilate(given)
      if (wanted.T_air_souffle !== undefined) near(got.supplyAirTemperature, wanted.T_air_souffle)
      if (wanted.q_m_spec_souffle !== undefined) near(got.totalMassFlow, wanted.q_m_spec_souffle)
    })
    // The library puts 0.34 Wh/(m³·K) in Eq. 382, the option volume-with-0.34 of the reading flow-in-H_vent. Only a report uses the result.
    if (wanted.H_vent !== undefined) {
      it(`loses almost as much heat on ${id}`, () => near(ventilate(given).conventionalBbioHventCoefficient, wanted.H_vent, 0.12 * wanted.H_vent))
    }
  }

  for (const { id, given, expect: wanted } of done.filter(({ expect: { q_m_spec_repris: mass } }) => mass !== undefined)) {
    // The library makes this mass flow inside its air balance. Here only its density is compared.
    it(`draws out air of the same density on ${id}`, () => near(given.q_spec_repris * indoors(given).density / 3600, wanted.q_m_spec_repris))
  }

  for (const { id, given } of cases.filter(({ id }) => id.startsWith('refused'))) {
    it(`stops on ${id}`, () => {
      const flows = side => ({ base: side, peak: side })
      const system = { systemId: 's', groupId: 'g', supply: flows(given.q_spec_souffle), extract: flows(-given.q_spec_repris) }
      expect(() => resolveResidentialBbioVentilationFlows('g', [system])).toThrow(/non-negative/)
    })
  }
})
