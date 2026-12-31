// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  calculateSharedBoilersHour,
  prepareSharedNaturalGasCondensingBoiler
} from '../dist/method/core/generation/shared-natural-gas-condensing-boiler.js'
import { prepareWoodBoiler, woodBoilersHour } from '../dist/method/core/generation/wood-boiler.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/combustion-boiler.json', import.meta.url), 'utf8'))
/** A case of the independent reading may leave out a part. */
const near = (found, wanted, name) => wanted === undefined || expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

const owner = { generatorId: 'boiler', generationId: 'gas', groupId: 'home' }
const CATEGORY = { 'no-fan': 1, fan: 2, 'flue-damper': 3 }
const certified = valuePercentPCS => ({ status: 'CERTIFIED', valuePercentPCS, source: 'test' })
const measured = value => ({ status: 'MEASURED', value, source: 'test' })

const condenses = given => given.type_chaudiere === 'condensing'
/** Table 120 (p. 703) and the lowest water of p. 699. */
const isWood = given => given.type_chaudiere === 'wood'
const water = given => isWood(given) ? { nominal: [0, 70], intermediate: [0, 70], lowest: 70 } : condenses(given) ? { nominal: [0.2, 70], intermediate: [0.2, 33], lowest: 30 } : { nominal: [0.04, 70], intermediate: [0.05, 40], lowest: 40 }
const corrected = (efficiency, [slope, reference], waterC) => Math.min(100, efficiency + slope * (reference - waterC))

const kindOf = given => isWood(given)
  ? { kind: 'WOOD_BOILER' }
  : { fuel: 'NATURAL_GAS', ...(condenses(given) ? { kind: 'NATURAL_GAS_CONDENSING_BOILER', technology: 'CONDENSING' } : { kind: 'NATURAL_GAS_BOILER', technology: 'NON_CONDENSING' }) }

function boiler (given) {
  return (isWood(given) ? prepareWoodBoiler : prepareSharedNaturalGasCondensingBoiler)({
    ...owner,
    ...kindOf(given),
    service: 'HEATING_AND_ECS',
    count: given.R_dim,
    productId: 'test',
    source: 'test',
    basis: 'ACTUAL_DECLARATION',
    location: given.id_pos_gen === 1 ? 'HEATED_VOLUME' : 'UNHEATED',
    nominalPower: given.P_ngen * 1000,
    intermediatePower: given.P_int * 1000,
    nominalEfficiency: certified(given.R_pn),
    intermediateEfficiency: certified(given.R_pint),
    standbyLoss: measured(given.Q_po_30),
    standbyAuxiliary: measured(given.Wveille),
    intermediateAuxiliary: measured(given.Waux_int),
    nominalAuxiliary: measured(given.Waux_nom),
    wallLossCategory: CATEGORY[given.id_pertes_parois]
  })
}

/**
 * The library also wants the heat that belongs to the hour before, and checks it against the power at that temperature.
 * That is a rearranged input. For heating only the sign matters, so it gets 1 Wh or -1 Wh.
 */
function before (given) {
  const full = given.P_ngen * 1000 * corrected(given.R_pn, water(given).nominal, given.theta_aval_cr_ecs_1) / given.R_pn
  const fullRooms = given.P_ngen * 1000 * corrected(given.R_pn, water(given).nominal, given.theta_aval_cr_ch_1) / given.R_pn
  const rooms = Math.sign(given.Q_fou_ch_1)
  return {
    ...owner,
    endHour: 0,
    ecs: { suppliedEnergy: given.R_fonctecs_1 * full, waterTemperatureC: given.theta_aval_cr_ecs_1, runtimeRatio: given.R_fonctecs_1 },
    heating: { suppliedEnergy: rooms, waterTemperatureC: given.theta_aval_cr_ch_1, runtimeRatio: rooms / fullRooms }
  }
}

function hour (given) {
  return (isWood(given) ? woodBoilersHour : calculateSharedBoilersHour)(boiler(given), {
    ...owner,
    endHour: 1,
    heatingEnabled: given.Aut_ch === 1 && given.id_fougen !== 'hot-water',
    ecsEnabled: given.id_encl === 1 && given.id_fougen !== 'heating',
    ambientTemperatureC: given.theta_amb,
    ecs: { requestedEnergyIncludingCarry: given.Q_req_ecs, waterTemperatureC: given.theta_aval_ecs },
    heating: { requestedEnergyIncludingCarry: given.Q_req_ch, waterTemperatureC: given.theta_aval_ch },
    previous: before(given)
  })
}

// The library knows boilers for wood and for natural gas, condensing or not, and several equal ones (AMB-222). It follows the chosen option of every reading.
const comparable = cases.filter(({ given, readings }) =>
  !readings && given.PCSI === (isWood(given) ? 1.08 : 1.11))
// A wood boiler that worked in the hour before did so at 70 °C or more (p. 699). Some random cases say less, and the library refuses that.
const wasTooCool = ({ given }) => isWood(given) &&
  ((given.R_fonctecs_1 > 0 && given.theta_aval_cr_ecs_1 < 70) || (given.Q_fou_ch_1 > 0 && given.theta_aval_cr_ch_1 < 70))
const calculated = comparable.filter(item => item.expect !== 'refused' && !wasTooCool(item))
function agreesOnTheHeat (found, wanted) {
  near(found.ecs.suppliedEnergy, wanted.Q_fou_ecs, 'Q_fou_ecs')
  near(found.heating.suppliedEnergy, wanted.Q_fou_ch, 'Q_fou_ch')
  near(found.ecs.remainingEnergy, wanted.Q_rest_ecs, 'Q_rest_ecs')
  near(found.heating.remainingEnergy, wanted.Q_rest_ch, 'Q_rest_ch')
  near(found.suppliedEnergy, wanted.Q_fou, 'Q_fou')
  near(found.loadingRatio, wanted.tau_charge, 'tau_charge')
  near(found.ecs.runtimeRatio, wanted.R_fonctecs, 'R_fonctecs')
}

const fuelOf = service => service.woodEnergy ?? service.gasEnergy

function agrees (found, wanted) {
  agreesOnTheHeat(found, wanted)
  near(fuelOf(found), wanted.Q_cons, 'Q_cons')
  near(found.thermalLossEnergy, wanted.Q_pertes, 'Q_pertes')
  near(found.efficiency, wanted.eta_eff, 'eta_eff')
  near(fuelOf(found.heating), wanted.Q_cef_1_engen, 'Q_cef_1_engen')
  near(fuelOf(found.ecs), wanted.Q_cef_3_engen, 'Q_cef_3_engen')
  near(found.ecs.auxiliaryEnergy, wanted.Q_cef_3_50, 'Q_cef_3_50')
}

describe('a boiler', () => {
  it('is compared with every kind, and with several', () => {
    const count = kind => calculated.filter(kind).length
    expect([count(({ given }) => given.type_chaudiere === 'classic') > 5, count(({ given }) => isWood(given)) > 10, count(({ given }) => given.R_dim > 1) > 5]).toEqual([true, true, true])
  })

  // Issue 124. One hour at rest at 30 K loses 200 W, and hot water of 1 Wh leaves practically all of it to heating.
  it('counts the rest of an hour once when it makes hot water in the heating season', () => {
    const { given } = calculated.find(item => item.given.id_fougen === 'both' && !isWood(item.given))
    const case124 = { ...given, Aut_ch: 1, id_encl: 1, Q_req_ecs: 1, Q_req_ch: 0, theta_aval_ecs: 50, theta_amb: 20, Q_po_30: 200, Wveille: 20 }
    const found = hour(case124)
    expect(found.thermalLossEnergy).toBeCloseTo(200, 0)
    expect(found.auxiliaryEnergy).toBeCloseTo(20, 1)
    expect(found.ecs.auxiliaryEnergy).toBeLessThan(0.1)
  })

  // Issue 125. 97 % at 70 °C would be 104 % at 35 °C.
  it('gives no more heat than the gas holds when the water is cool', () => {
    const { given } = calculated.find(item => item.given.id_fougen === 'both' && !isWood(item.given))
    const found = hour({ ...given, P_ngen: 20, P_int: 6, R_pn: 97, R_pint: 99.5, Aut_ch: 1, Q_req_ecs: 0, Q_req_ch: 20000, theta_aval_ch: 35 })
    expect(found.heating.correctedEfficiencies.nominalPercentPCS).toBe(100)
    expect(found.gasEnergy * 1.11).toBeGreaterThanOrEqual(found.suppliedEnergy)
  })

  it.each(calculated)('agrees on $id', ({ given, expect: wanted }) => {
    const found = hour(given)
    agrees(found, wanted)
    near(found.auxiliaryEnergy, wanted.W_aux_pro, 'W_aux_pro')
    near(found.heating.auxiliaryEnergy, wanted.Q_cef_1_50, 'Q_cef_1_50')
    near(found.componentAmbientEnergy, wanted.phi_vc, 'phi_vc')
  })

  // AMB-574, and the reading part-load-power-above-full-power: 10 kW and 9.5 kW at part load, with 20 % and 90 %. Water of 100 °C gives 14 % and 76.6 %, so 7.0 and 8.1 kW.
  it('cycles at every load when its power at part load is the larger one', () => {
    const { given } = calculated.find(item => condenses(item.given) && item.given.id_fougen === 'heating' && item.given.R_dim === 1)
    const found = hour({ ...given, P_ngen: 10, P_int: 9.5, R_pn: 20, R_pint: 90, Q_po_30: 0, Wveille: 10, Waux_int: 40, Waux_nom: 90, Aut_ch: 1, Q_req_ch: 20000, theta_aval_ch: 100 })
    const part = 9500 * 76.6 / 90, load = 7000 / part
    expect(found.heating.suppliedEnergy).toBeCloseTo(7000, 6)
    expect(found.heating.thermalLossEnergy).toBeCloseTo(load * part * (100 / 76.6 - 1), 6)
    expect(found.heating.auxiliaryEnergy).toBeCloseTo(load * 40 + (1 - load) * 10, 6)
  })

  it.each(comparable.filter(item => item.expect !== 'refused' && wasTooCool(item)))('refuses the hour before of $id', ({ given }) => {
    expect(() => hour(given)).toThrow(/corrected operating temperature/)
  })

  // These conditions belong to the caller in the library: it takes a demand and ignores it while the service is off.
  const callerRefuses = ({ given }) => (given.Q_req_ch > 0 && (given.Aut_ch === 0 || given.id_fougen === 'hot-water')) ||
    (given.Q_req_ecs > 0 && (given.id_encl === 0 || given.id_fougen === 'heating'))
  it.each(comparable.filter(item => item.expect === 'refused' && !callerRefuses(item)))('refuses $id', ({ given }) => {
    expect(() => hour(given)).toThrow(/request|boiler/)
  })
})
