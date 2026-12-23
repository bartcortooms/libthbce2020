// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { celsius } from '../dist/method/utils/units.js'
import { createBbioInternalAirState, createCtaDryAirState, createExternalAirState, createInternalAirState } from '../dist/method/core/ventilation/air-state.js'
import { calculateDhDoubleFlowHour } from '../dist/method/core/ventilation/dh-double-flow.js'
import { calculateDhSingleFlowExtractionHour } from '../dist/method/core/ventilation/dh-single-flow.js'
import { calculateFixedResidentialMouth } from '../dist/method/core/ventilation/residential-installed-mouth.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/extract-fan.json', import.meta.url), 'utf8'))
// A case with `readings` follows an option that neither the specification nor the library takes. The library has no stronger ventilation against heat.
const done = cases.filter(({ given, expect: wanted, readings }) => wanted !== 'refused' && !readings && !given.i_rafnoc_active)
const near = (got, wanted) => expect(Math.abs(got - wanted), `${got} for ${wanted}`).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

const NONE = names => Object.fromEntries(names.map(name => [name, 'NONE']))
const OWNER = { groupId: 'group', systemId: 'system', usage: 'INDIVIDUAL_HOUSE' }
const OVERRUN = 1.15
/** One outlet or inlet with ducts of its own. */
const mouth = (direction, systemKind, flow, area, share) => ({
  ...OWNER, mouthId: direction, systemKind, direction, baseFlow: flow, peakFlow: flow, overrun: 'CERTIFIED_AUTOREGULATING', leakageClass: 'C',
  ducts: { kind: 'DECLARED', area, heatedVolumeLeakageFraction: share, airtightnessTestAtReception: 'PERFORMED' }
})
const airOf = (theta, omega) => (omega < 0 ? createBbioInternalAirState : createInternalAirState)(celsius(theta), omega)

/** The library has one outlet per system, so it takes one number of hours. The largest of the outlets is chosen here. */
const fanPower = g => calculateDhSingleFlowExtractionHour({
  ...OWNER, kind: 'FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION', extract: mouth('EXTRACT', 'SINGLE_FLOW', 30, 0, 0),
  fans: { extractBaseW: g.Pventbase, extractPeakW: g.Pventpointe, peakHoursPerWeek: Math.max(...g.Dugd) },
  extras: NONE(['mechanicalSupply', 'heatRecovery', 'exhaustAirRecovery', 'climaticWell', 'hydraulicWell', 'mechanicalOverventilation', 'recirculation'])
}, { hour: 1, groupId: 'group', previousGroup: { endHour: 0, air: airOf(19, 0) } }).diagnostics.extractFanW

/** What the library leaks through one m² of class C, in a house. */
const leakPerM2 = calculateFixedResidentialMouth(mouth('EXTRACT', 'SINGLE_FLOW', 30, 1, 0)).fanFlow - 30 * OVERRUN

/**
 * The library does not calculate the temperature of the air of a single-flow system. It does for the extract side of a double-flow system, which has
 * the same duct and fan (Eqs. 469 to 474). It takes the density of dry air at 20 °C there, and derives the leaks from the area. So the inputs are rearranged:
 * the flow gives the same mass, the area gives the same leaks, and the resistance gives the same loss of heat.
 */
function airAtTheFan(g, i, power) {
  const theta = g.theta_i_fin[i], share = g.Ratfuitevc[i]
  const sameMass = airOf(theta, g.omega_i_fin[i]).density / createCtaDryAirState(celsius(theta)).density
  const leaks = share === 1 ? 0 : (g.q_spec_repris[i] - g.q_repris_cond[i]) / (1 - share) * sameMass
  // Without leaks a very small area is left, for the heat that the ducts lose.
  const area = Math.max(leaks / leakPerM2, 1e-9)
  const resistance = g.A_cond_rep[i] === 0 ? 1e15 : (g.R_rep[i] + 0.02) * area / g.A_cond_rep[i] - 0.02
  const flow = (-g.q_repris_cond[i] * sameMass - leaks) / OVERRUN
  // The library cannot be given a negative resistance, nor leaks larger than the whole flow.
  if (resistance < 0 || flow <= 0) return null
  return calculateDhDoubleFlowHour({
    ...OWNER, kind: 'FIXED_RESIDENTIAL_DOUBLE_FLOW', ductAmbientReductionFactor: g.b[i],
    supply: { ...mouth('SUPPLY', 'DOUBLE_FLOW', 30, 0, 0), outsideDuctResistanceM2KPerW: 1 },
    extract: { ...mouth('EXTRACT', 'DOUBLE_FLOW', flow, area, share), outsideDuctResistanceM2KPerW: resistance },
    fans: { supplyBaseW: 0, supplyPeakW: 0, extractBaseW: power, extractPeakW: power, peakHoursPerWeek: 0 },
    exchanger: { kind: 'SIMPLIFIED', frostProtection: 'NONE', efficiency: 0, efficiencyStatus: 'CERTIFIED', electricalPowerW: 0, exhaustFrostLimit: celsius(0), bypass: { kind: 'NONE' } },
    extras: NONE(['climaticWell', 'hydraulicWell', 'preheating', 'precooling', 'winterHumidification', 'summerHumidification', 'mechanicalOverventilation', 'recirculation'])
  }, {
    hour: 1, groupId: 'group', externalAir: createExternalAirState(celsius(g.theta_ext), 0.001), previousGroup: { endHour: 0, air: airOf(theta, g.omega_i_fin[i]) },
    previousSupply: { endHour: 0, densityConvention: 'annex-iii-6.3-dry-20c', density: 1.2 }, heatingAuthorized: false
  }).diagnostics
}

describe('spec: fan of an extract ventilation system in dwellings', () => {
  let ducts = 0, fans = 0
  for (const { id, given, expect: wanted, intermediate } of done) {
    it(`uses the same electricity on ${id}`, () => near(fanPower(given), wanted.Cvent))
    // A case of an independent reader may lack the temperature of each duct.
    const each = given.q_repris_cond.flatMap((flow, i) => flow === 0 ? [] : [{ i, air: airAtTheFan(given, i, wanted.Cvent) }]).filter(({ air }) => air)
    if (each.length === 0 || !intermediate?.T_extr1_g) continue
    ducts += each.length
    it(`has the same air at the end of the ducts on ${id}`, () => {
      for (const { i, air } of each) near(air.returnDuctOutletTemperatureC, intermediate.T_extr1_g[i])
    })
    // The library knows one group per system, so it does not mix the air of several.
    if (given.q_repris_cond.length > 1) continue
    fans += 1
    it(`has the same air after the fan on ${id}`, () => near(each[0].air.returnAfterFanTemperatureC, wanted.T_air_extrait))
  }

  it('was compared on enough cases', () => {
    expect(ducts).toBeGreaterThanOrEqual(40)
    expect(fans).toBeGreaterThanOrEqual(25)
  })
})
