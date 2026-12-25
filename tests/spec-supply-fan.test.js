// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { celsius } from '../dist/method/utils/units.js'
import { createExternalAirState, createInternalAirState } from '../dist/method/core/ventilation/air-state.js'
import { calculateDhSupplyFlowHour } from '../dist/method/core/ventilation/dh-supply-flow.js'
import { calculateFixedResidentialMouth } from '../dist/method/core/ventilation/residential-installed-mouth.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/supply-fan.json', import.meta.url), 'utf8'))
const near = (got, wanted) => expect(Math.abs(got - wanted), `${got} for ${wanted}`).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

/**
 * The library knows one group, no ground duct, and no humidity below 0.
 * Cases that follow an option that is not chosen are left out, and so are hours with stronger ventilation against heat, which the library does not have.
 */
const done = cases.filter(({ expect: wanted, readings, given }) => wanted !== 'refused' && !readings && !given.i_rafnoc_active && given.theta_i_fin.length === 1 && given.theta_an === given.theta_ext && given.we >= 0)

const OWNER = { groupId: 'group', systemId: 'system', usage: 'INDIVIDUAL_HOUSE' }
const OVERRUN = 1.15
/** All supply vents, with ducts of their own. */
const mouth = (flow, area, share, resistance) => ({
  ...OWNER, mouthId: 'vents', systemKind: 'SINGLE_FLOW', direction: 'SUPPLY', baseFlow: flow, peakFlow: flow, overrun: 'CERTIFIED_AUTOREGULATING', leakageClass: 'C',
  outsideDuctResistanceM2KPerW: resistance, ducts: { kind: 'DECLARED', area, heatedVolumeLeakageFraction: share, airtightnessTestAtReception: 'PERFORMED' }
})
/** What the library leaks through one m² of class C, in a house. */
const leakPerM2 = calculateFixedResidentialMouth(mouth(30, 1, 0, 1)).fanFlow - 30 * OVERRUN

/** The library derives the leaks from the area. So the inputs are rearranged: the area gives the same leaks, and the resistance the same loss of heat. */
function supplied(g) {
  const share = g.Ratfuitevc[0]
  const leaks = share === 1 ? 0 : (g.q_souffle_cond[0] - g.q_spec_souffle[0]) / (1 - share)
  // Without leaks a very small area is left, for the heat that the ducts exchange.
  const area = Math.max(leaks / leakPerM2, 1e-9)
  const resistance = g.A_cond_souffle[0] === 0 ? 1e15 : (g.R_souf[0] + 0.02) * area / g.A_cond_souffle[0] - 0.02
  const flow = (g.q_souffle_cond[0] - leaks) / OVERRUN
  // The library cannot be given a negative resistance, nor leaks larger than the whole flow.
  if (resistance < 0 || flow <= 0) return null
  return calculateDhSupplyFlowHour({
    ...OWNER, kind: 'FIXED_RESIDENTIAL_SINGLE_FLOW_SUPPLY', ductAmbientReductionFactor: g.b[0], supply: mouth(flow, area, share, resistance),
    // One number of hours in the library: the largest of the vents is chosen here.
    fans: { supplyBaseW: g.Pventbase, supplyPeakW: g.Pventpointe, peakHoursPerWeek: Math.max(...g.Dugd) },
    extras: { climaticWell: 'NONE', hydraulicWell: 'NONE', preheating: 'NONE', mechanicalOverventilation: 'NONE' }
  }, {
    hour: 1, groupId: 'group', externalAir: createExternalAirState(celsius(g.theta_ext), g.we), previousGroup: { endHour: 0, air: createInternalAirState(celsius(g.theta_i_fin[0]), 0.005) },
    previousSupply: { endHour: 0, densityConvention: 'annex-iii-6.5-dry-19c', density: g.rho_air_souffle_1[0] }
  })
}

describe('spec: fan that blows fresh air into dwellings', () => {
  const compared = done.map(({ id, given, expect: wanted }) => ({ id, wanted, air: supplied(given) })).filter(({ air }) => air)
  for (const { id, wanted, air } of compared) {
    it(`has the same electricity and the same air on ${id}`, () => {
      near(air.diagnostics.supplyFanW, wanted.Cvent)
      near(air.supplyAir.temperature, wanted.T_air_souffle[0])
      // The density that the next hour takes (Eq. 670).
      if (wanted.rho_air_souffle) near(air.nextSupply.density, wanted.rho_air_souffle[0])
      // Its mass flow into the group (Eq. 157) has the density of Eq. 133, as here. A reader's case may lack it.
      if (wanted.q_m_spec_souffle) near(air.supplyAir.density * air.supplyMouth.groupFlow / 3600, wanted.q_m_spec_souffle[0])
    })
  }

  it('was compared on enough cases', () => expect(compared.length).toBeGreaterThanOrEqual(20))
})
