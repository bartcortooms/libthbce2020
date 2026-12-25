// The ground as a source of heat, against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { groundTemperatureOfMonth, loadOfHour, prepareGroundSource, splitSourceElectricity } from '../dist/method/core/generation/ground-source.js'

const vectors = name => JSON.parse(readFileSync(new URL('../spec/vectors/' + name + '.json', import.meta.url), 'utf8')).cases
// The library follows the chosen reading of every ambiguity, so it is not compared with the others.
const chosen = name => vectors(name).filter(item => item.expect !== 'refused' && !item.readings)
const sum = values => values.reduce((total, value) => total + value, 0)

const circuit = {
  kind: 'WATER_CIRCUIT_IN_GROUND', minimumGroundC: 10, maximumGroundC: 10, coldestMonth: 2, thermalResistanceMKPerW: 0.1, totalLengthM: 100,
  coolingOfWater: { status: 'SOURCE_DEFAULT' }, pump: { control: 'PERMANENT', powerW: 0 }, source: 'test'
}
const { coolingOfWater: _cooling, pump: _pump, ...pipes } = circuit
const soil = { ...pipes, kind: 'REFRIGERANT_PIPES_IN_GROUND' }
const still = (source, given) => ({
  ...source, minimumGroundC: given.theta_b, maximumGroundC: given.theta_b, thermalResistanceMKPerW: given.R_b, totalLengthM: given.L
})
const heat = given => ({ heatIntoGroundWh: sum(given.phi_rejet_gnr_previous) })

describe('the ground without a machine', () => {
  it.each(chosen('ground-temperature-of-the-month'))('$id', ({ given, expect: wanted }) => {
    const range = { minimumGroundC: given.theta_min_source, maximumGroundC: given.theta_max_source, coldestMonth: given.id_mois_mini }
    expect(groundTemperatureOfMonth(range, given.IMOIS)).toBeCloseTo(wanted.theta_b, 9)
  })
})

describe('water that comes from probes', () => {
  // Heat put into the ground by a machine that cools takes the default of 5 K here, so only those cases are compared.
  const cases = chosen('heat-pump-water-source').filter(({ given }) => given.source === 'probes' &&
    (sum(given.phi_rejet_gnr_previous) <= 0 || given.delta_theta_Cond_FR === 5))
  it('has cases', () => expect(cases.length).toBeGreaterThan(30))
  it.each(cases)('$id', ({ given, expect: wanted }) => {
    const source = prepareGroundSource({ ...still(circuit, given), coolingOfWater: { status: 'DECLARED', kelvin: given.delta_theta_Evap_CH } })
    const { fluidC, sourceC } = source.temperatures(1, heat(given))
    expect(fluidC).toBeCloseTo(wanted.theta_f, 9)
    expect(sourceC).toBeCloseTo(wanted.theta_amont, 9)
  })
})

describe('refrigerant pipes in the soil', () => {
  // The library has no temperatures below -50 °C, so it refuses such a fluid.
  const isPossible = item => item.expect.theta_f >= -50
  it.each(chosen('heat-pump-soil-source').filter(item => !isPossible(item)))('$id is too cold for the library', ({ given }) => {
    expect(() => prepareGroundSource(still(soil, given)).temperatures(1, heat(given))).toThrow(/totalLengthM/)
  })
  it.each(chosen('heat-pump-soil-source').filter(isPossible))('$id', ({ given, expect: wanted }) => {
    const { fluidC, sourceC } = prepareGroundSource(still(soil, given)).temperatures(1, heat(given))
    expect(fluidC).toBeCloseTo(wanted.theta_f, 9)
    expect(sourceC).toBeCloseTo(wanted.theta_amont, 9)
  })
})

describe('the pump of the ground', () => {
  const control = given => given.id_gest_captage === 'permanent' ? 'PERMANENT'
    : given.id_gest_pompe_captage_cont_var === 'variable-speed' ? 'ON_DEMAND_VARIABLE_SPEED' : 'ON_DEMAND'
  const cases = chosen('heat-pump-source-pumps').filter(({ given }) => ['probes', 'soil'].includes(given.source))
  it.each(cases)('$id', ({ given, expect: wanted }) => {
    const source = prepareGroundSource(given.source === 'soil' ? soil
      : { ...circuit, pump: { control: control(given), powerW: given.P_pompes_captage } })
    expect(source.pumpElectricity(wanted.tau_charge)).toBeCloseTo(wanted.W_aux_am, 9)
  })
})

describe('the electricity of the source, by use', () => {
  // For a heat pump the load for hot water is the time it takes at full power, so the library has one number for both.
  const cases = chosen('source-electricity-by-use')
    .filter(({ given }) => given.id_fougen === 'heating-and-hot-water' && given.tau_charge_ecs === given.R_fonctecs)
  it('has cases', () => expect(cases.length).toBeGreaterThan(5))
  it.each(cases)('$id', ({ given, expect: wanted }) => {
    const hour = { hotWaterFraction: given.R_fonctecs, heatingAvailableFraction: given.R_pui_dispo, heatingLoad: given.tau_charge_ch,
      heatingAuthorized: given.Aut_ch === 1 }
    expect(loadOfHour(hour)).toBeCloseTo(wanted.tau_charge_gnr, 9)
    const { heating, ecs } = splitSourceElectricity(1, hour)
    expect(ecs).toBeCloseTo(wanted.part_aux_ecs, 9)
    expect(heating).toBeCloseTo(wanted.part_aux_ch, 9)
  })
})
