// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { BBIO_CALCULATED_WATER_PROVENANCE, calculateBbioMoistureHour } from '../dist/method/core/thermal-model/dh-moisture.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/water-balance-of-a-group.json', import.meta.url), 'utf8'))

/** The library takes a list of flows and their humidity. The two sums make one such flow. It takes moisture in kg/s. */
const balance = g => calculateBbioMoistureHour({
  groupId: 'g', endHour: 2,
  // Only a humidity that the library calculated itself may be below 0.
  previous: { groupId: 'g', endHour: 1, humidity: g.omega_i_fin, humidityProvenance: BBIO_CALCULATED_WATER_PROVENANCE },
  volume: g.V, previousAirDensity: g.rho_int, dehumidification: 'NONE',
  inlets: [{ id: 'all', massFlowKgPerS: g.sum_Qma, humidityKgPerKg: g.sum_Qma === 0 ? 0 : g.sum_omega_Qma / g.sum_Qma }],
  internalProductionKgPerS: (g.w_int_occ + g.w_int) / 3600
})

describe('spec: humidity of the air in a group at the end of an hour', () => {
  // A case with `readings` follows an option that neither the specification nor the library takes.
  for (const { id, given, expect: wanted } of cases.filter(({ expect: e, readings }) => e !== 'refused' && !readings)) {
    it(`gives the same humidity on ${id}`, () => {
      const { endpoint: { humidity } } = balance(given)
      expect(Math.abs(humidity - wanted.omega_i_end), `${humidity} for ${wanted.omega_i_end}`).toBeLessThanOrEqual(absolute)
    })
  }

  // The list of flows cannot hold water without air, and the library takes one total for the moisture. Those refusals cannot be compared.
  const visible = g => g.sum_Qma < 0 || g.V <= 0 || g.rho_int <= 0 || g.w_int_occ + g.w_int < 0
  for (const { id, given } of cases.filter(({ expect: e, given: g }) => e === 'refused' && visible(g))) {
    it(`stops on ${id}`, () => expect(() => balance(given)).toThrow(/nonnegative|positive/))
  }
})
