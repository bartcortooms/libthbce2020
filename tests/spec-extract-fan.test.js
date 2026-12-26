// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { celsius } from '../dist/method/utils/units.js'
import { createBbioInternalAirState, createInternalAirState } from '../dist/method/core/ventilation/air-state.js'
import { calculateExtractedAir } from '../dist/method/core/ventilation/extracted-air.js'
import { calculateDhSingleFlowExtractionHour } from '../dist/method/core/ventilation/dh-single-flow.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/extract-fan.json', import.meta.url), 'utf8'))
// A case with `readings` follows an option that neither the specification nor the library takes. The library has no stronger ventilation against heat.
const done = cases.filter(({ given, expect: wanted, readings }) => wanted !== 'refused' && !readings && !given.i_rafnoc_active)
const near = (got, wanted) => expect(Math.abs(got - wanted), `${got} for ${wanted}`).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

const NONE = names => Object.fromEntries(names.map(name => [name, 'NONE']))
const OWNER = { groupId: 'group', systemId: 'system', usage: 'INDIVIDUAL_HOUSE' }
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

/** The air of one group: at the end of the ducts with a fan without power, or behind the fan. */
const airOfGroup = (g, i, fanW) => calculateExtractedAir({
  roomsM3PerHour: -g.q_spec_repris[i], fanM3PerHour: -g.q_repris_cond[i], outsideDuctAreaM2: (1 - g.Ratfuitevc[i]) * g.A_cond_rep[i], fanW
}, { outsideDuctResistanceM2KPerW: g.R_rep[i], ductAmbientReductionFactor: g.b[i] }, {
  roomC: g.theta_i_fin[i], roomDensityKgPerM3: airOf(g.theta_i_fin[i], g.omega_i_fin[i]).density, outdoorC: g.theta_ext
})

describe('spec: fan of an extract ventilation system in dwellings', () => {
  let ducts = 0, fans = 0
  for (const { id, given, expect: wanted, intermediate } of done) {
    it(`uses the same electricity on ${id}`, () => near(fanPower(given), wanted.Cvent))
    // A case of an independent reader may lack the temperature of each duct.
    const each = given.q_repris_cond.flatMap((flow, i) => flow === 0 ? [] : [{ i, ducts: airOfGroup(given, i, 0), fan: airOfGroup(given, i, wanted.Cvent) }])
    if (each.length === 0 || !intermediate?.T_extr1_g) continue
    ducts += each.length
    it(`has the same air at the end of the ducts on ${id}`, () => {
      for (const { i, ducts: air } of each) near(air.temperatureC, intermediate.T_extr1_g[i])
    })
    // The library knows one group per system, so it does not mix the air of several.
    if (given.q_repris_cond.length > 1) continue
    fans += 1
    it(`has the same air after the fan on ${id}`, () => {
      near(each[0].fan.temperatureC, wanted.T_air_extrait)
      if ('q_m_air_extrait' in wanted) near(each[0].fan.massFlowKgPerS, Math.abs(wanted.q_m_air_extrait))
    })
  }

  it('was compared on enough cases', () => {
    expect(ducts).toBeGreaterThanOrEqual(40)
    expect(fans).toBeGreaterThanOrEqual(25)
  })
})
