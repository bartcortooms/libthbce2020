// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createConventionalExternalAirState, createExternalAirState, createInternalAirState } from '../dist/method/core/ventilation/air-state.js'
import { calculateDhDoubleFlowHour } from '../dist/method/core/ventilation/dh-double-flow.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/balanced-ventilation-of-a-dwelling.json', import.meta.url), 'utf8'))
// The library follows the option as-printed of the reading unequal-flows, and the chosen one of every other. It has no stronger ventilation against heat.
const asPrinted = readings => Object.keys(readings).length === 1 && readings['unequal-flows'] === 'as-printed'
const done = cases.filter(({ given, expect: wanted, readings }) => wanted !== 'refused' && (!readings || asPrinted(readings)) && !given.i_rafnoc_active)
/**
 * A known difference: the stale air behind the exchanger. In the library it loses as many kelvins as the fresh air gains (Eq. 513 as printed). In the
 * specification (reading unequal-flows) it loses as much heat, so the loss of the library is multiplied here by the fresh air over the stale air. Everything else is compared as it is.
 * The specification also limits that heat to what the stale air can give. `beyondTheStaleAir` finds the cases in which the library passes more.
 */
function rejected({ diagnostics, systemMassFlows }, readings) {
  const { returnAfterFanTemperatureC: before, rejectedTemperatureC: after } = diagnostics
  return readings ? after : before - (before - after) * systemMassFlows.supplyFanMassKgPerS / -systemMassFlows.extractFanMassKgPerS
}
/** The library then warms the fresh air with heat that the stale air does not have (reading unequal-flows, option same-heat-with-a-limit). */
function beyondTheStaleAir({ diagnostics, systemMassFlows }, readings) {
  return !readings && diagnostics.efficiency * systemMassFlows.supplyFanMassKgPerS > -systemMassFlows.extractFanMassKgPerS * (1 + 1e-12)
}
/** An independent case does not give every output. */
const near = (got, wanted) => {
  if (wanted !== undefined) expect(Math.abs(got - wanted), `${got} for ${wanted}`).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))
}

const STATUS = { declared: 'DECLARED', justified: 'JUSTIFIED', certified: 'CERTIFIED' }
const CDEP = 1.15
/** Leak of 1 m² of class C duct in a house, m³/h: Eq. 419 with Tables 59 and 60. */
const LEAK = 3600 * 0.003e-3 * 80 ** 0.667

/**
 * The library takes the flow of an outlet and its ducts, not the flows that the specification asks for. This turns the inputs round: it finds an outlet and
 * ducts, all outside the heated volume, that have the wanted flows. The resistance then makes up for the other area. Both sides use the printed 0.02.
 */
function mouth(direction, group, fan, area, share, resistance) {
  const ductArea = (fan - group) / LEAK
  const outside = (1 - share) * area
  return {
    groupId: 'group', systemId: 'unit', mouthId: direction, usage: 'INDIVIDUAL_HOUSE', systemKind: 'DOUBLE_FLOW', direction,
    baseFlow: group / CDEP, peakFlow: group / CDEP, overrun: 'CERTIFIED_AUTOREGULATING', leakageClass: 'C',
    ducts: { kind: 'DECLARED', area: ductArea, heatedVolumeLeakageFraction: 0, airtightnessTestAtReception: 'PERFORMED' },
    outsideDuctResistanceM2KPerW: outside === 0 ? 1e30 : ductArea * (resistance + 0.02) / outside - 0.02
  }
}

function hour(g, runsInFrost = false) {
  const system = {
    groupId: 'group', systemId: 'unit', usage: 'INDIVIDUAL_HOUSE', kind: 'FIXED_RESIDENTIAL_DOUBLE_FLOW',
    supply: mouth('SUPPLY', g.q_spec_souffle[0], g.q_souffle_cond[0], g.A_cond_souffle[0], g.Ratfuitevc_souffle[0], g.R_sou[0]),
    extract: mouth('EXTRACT', -g.q_spec_repris[0], -g.q_repris_cond[0], g.A_cond_rep[0], g.Ratfuitevc_rep[0], g.R_rep[0]),
    ductAmbientReductionFactor: g.b_et,
    fans: { supplyBaseW: g.Pvent_base_sou, supplyPeakW: g.Pvent_pointe_sou, extractBaseW: g.Pvent_base_rep, extractPeakW: g.Pvent_pointe_rep, peakHoursPerWeek: Math.max(...g.Dugd) },
    exchanger: {
      kind: 'SIMPLIFIED', efficiencyStatus: STATUS[g.statut_echangeur], efficiency: g.epsilon_saisi, electricalPowerW: g.P_ech, frostProtection: 'NONE', exhaustFrostLimit: g.theta_s_ech_rep_LIM,
      bypass: g.isbypass === '0' ? { kind: 'NONE' } : {
        kind: 'TEMPERATURE_CONTROLLED', heatingOutdoorThreshold: g.theta_ext_bypass_hiver, heatingIndoorThreshold: g.theta_int_bypass_hiver,
        otherOutdoorThreshold: g.theta_ext_bypass_ete, otherIndoorThreshold: g.theta_int_bypass_ete
      }
    },
    extras: Object.fromEntries(['climaticWell', 'hydraulicWell', 'preheating', 'precooling', 'winterHumidification', 'summerHumidification', 'mechanicalOverventilation', 'recirculation'].map(name => [name, 'NONE']))
  }
  return calculateDhDoubleFlowHour(system, {
    hour: 2, groupId: 'group', heatingAuthorized: g.Aut_ch === 1,
    externalAir: (g.we < 0 ? createConventionalExternalAirState : createExternalAirState)(g.theta_ext, g.we),
    previousGroup: { endHour: 1, air: createInternalAirState(g.theta_i_fin[0], g.omega_i_fin[0]) },
    previousSupply: { endHour: 1, densityConvention: 'annex-iii-6.3-dry-20c', density: g.rho_air_souffle_1[0] }, runsInFrost
  })
}

/** The library has one group, and always ducts that can carry the wanted leaks: without leaks outside the rooms it needs ducts that lose no heat. */
const carried = (group, fan, area, share, resistance) => fan > group ? (fan - group) / LEAK * (resistance + 0.02) >= 0.02 * (1 - share) * area : (1 - share) * area === 0
const described = g => g.theta_i_fin.length === 1
  && carried(g.q_spec_souffle[0], g.q_souffle_cond[0], g.A_cond_souffle[0], g.Ratfuitevc_souffle[0], g.R_sou[0])
  && carried(-g.q_spec_repris[0], -g.q_repris_cond[0], g.A_cond_rep[0], g.Ratfuitevc_rep[0], g.R_rep[0])
/** Whether the specification stops the exchanger for frost. `own` is an hour in which it goes on. */
const stopsForFrost = (g, own, readings) => !own.diagnostics.temperatureBypass && own.diagnostics.efficiency > 0 && rejected(own, readings) < g.theta_s_ech_rep_LIM

describe('spec: air that a heat-recovery unit blows into a dwelling', () => {
  let compared = 0
  let frost = 0
  let limited = 0
  let beyond = 0
  for (const { id, given, readings, expect: wanted } of done.filter(({ given: g }) => described(g))) {
    if (given.b_et < 0 || given.b_et > 1) {
      beyond += 1
      it(`${id}: the library refuses ducts that are colder than outdoors or warmer than the group`, () => {
        expect(() => hour(given)).toThrow(/duct ambient reduction factor/)
      })
      continue
    }
    const own = hour(given, true)
    if (beyondTheStaleAir(own, readings)) {
      limited += 1
      it(`${id}: the library passes more heat than the stale air can give`, () => {
        const { returnAfterFanTemperatureC: before } = own.diagnostics
        const freezes = Math.min(before, given.theta_ext) < given.theta_s_ech_rep_LIM
        near(own.diagnostics.extractFanW + own.diagnostics.supplyFanW, wanted.W_vent)
        near(freezes ? before : given.theta_ext, wanted.T_air_extrait)
        expect(Math.abs(rejected(own) - before)).toBeGreaterThan(Math.abs(given.theta_ext - before))
      })
      continue
    }
    if (stopsForFrost(given, own, readings)) {
      frost += 1
      it(`${id}: the exchanger stops for frost, and goes on closest to official results`, () => {
        const stopped = hour(given)
        near(own.diagnostics.extractFanW + own.diagnostics.supplyFanW, wanted.W_vent)
        expect(own.supplyAir.temperature).not.toBeCloseTo(wanted.T_air_souffle[0], 6)
        near(stopped.supplyAir.temperature, wanted.T_air_souffle[0])
        near(rejected(stopped), wanted.T_air_extrait)
        near(stopped.diagnostics.exchangerElectricityWh, wanted.W_ech)
      })
      continue
    }
    compared += 1
    it(id, () => {
      expect(hour(given).diagnostics.efficiency).toBe(own.diagnostics.efficiency)
      near(own.supplyAir.temperature, wanted.T_air_souffle?.[0])
      near(own.supplyAir.humidityRatio, wanted.omega_air_souffle)
      near(own.nextSupply.density, wanted.rho_air_souffle?.[0])
      near(own.diagnostics.fanElectricityWh, wanted.W_vent)
      near(own.diagnostics.exchangerElectricityWh, wanted.W_ech)
      near(own.diagnostics.fanElectricityWh + own.diagnostics.exchangerElectricityWh, wanted.W_aux_v_gr?.[0])
      near(rejected(own, readings), wanted.T_air_extrait)
      near(-own.systemMassFlows.extractFanMassKgPerS, wanted.q_m_air_extrait)
      // The zone balance multiplies these volume flows by the densities of its own air states (Eqs. 156 and 157).
      near(own.pressureMechanical.supplyFlow * own.supplyAir.density / 3600, wanted.q_m_spec_souffle?.[0])
      near(-own.pressureMechanical.extractFlow * createInternalAirState(given.theta_i_fin[0], given.omega_i_fin[0]).density / 3600, wanted.q_m_spec_repris?.[0])
    })
  }
  it('compares cases of both options of unequal-flows, with flows that differ', () => {
    const unequal = done.filter(({ given: g }) => described(g) && g.q_souffle_cond[0] !== -g.q_repris_cond[0])
    expect(unequal.filter(({ readings }) => readings).length).toBeGreaterThan(3)
    expect(unequal.filter(({ readings }) => !readings).length).toBeGreaterThan(20)
  })
  it('compared on enough cases', () => {
    expect(compared).toBeGreaterThan(25)
    expect(frost).toBeGreaterThan(3)
    expect(limited).toBeGreaterThan(1)
    expect(beyond).toBeGreaterThan(1)
  })
})
