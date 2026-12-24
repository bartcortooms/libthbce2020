// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  calculateInstantaneousNaturalGasWaterHeaterHour,
  prepareInstantaneousNaturalGasWaterHeater
} from '../dist/method/core/generation/instantaneous-natural-gas-water-heater.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/gas-water-heater.json', import.meta.url), 'utf8'))
/** A case of the independent reading may leave out a part. */
const near = (found, wanted, name) => wanted === undefined || expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

const owner = { generatorId: 'heater', generationId: 'gas', groupId: 'home' }
const CATEGORY = { 'no-fan': 1, fan: 2, 'flue-damper': 3 }
const source = 'test'
const power = (status, powerW) => status === 'default' ? { status: 'SOURCE_DEFAULT', source } : { status: 'ACTUAL', powerW, source }

function heater (given) {
  return prepareInstantaneousNaturalGasWaterHeater({
    ...owner,
    kind: 'INSTANTANEOUS_NATURAL_GAS_WATER_HEATER',
    type: 104,
    fuel: 'NATURAL_GAS',
    service: 'ECS_ONLY',
    pilot: 'NONE',
    count: 1,
    productId: 'test',
    source,
    basis: 'ACTUAL_DECLARATION',
    nominalPowerKW: given.P_ngen,
    nominalEfficiency: given.statut_R_pn === 'default'
      ? { status: 'SOURCE_DEFAULT', source }
      : { status: 'CERTIFIED', percentPCI: given.R_pn_saisi, source },
    standbyLossAt30: power(given.statut_Q_po_30, given.Q_po_30_saisi),
    nominalAuxiliary: power(given.statut_Waux_nom, given.Waux_nom_saisi),
    standbyAuxiliaryPowerW: given.Wveille_saisi,
    standbyAuxiliarySource: source,
    minimumWaterTemperature: { status: 'ACTUAL', temperatureC: given.theta_fonct_min, source },
    connection: given.id_raccord_gnr === 'permanent' ? 'PERMANENT' : 'ISOLATED',
    location: given.id_pos_gen === 1 ? 'HEATED_VOLUME' : 'UNHEATED',
    wallLossCategory: CATEGORY[given.id_pertes_parois]
  })
}

/** The library also wants the heat of the hour before, which follows from the part of the hour and the power, and that hour's water. */
function hour (given) {
  return calculateInstantaneousNaturalGasWaterHeaterHour(heater(given), {
    ...owner,
    endHour: 1,
    ecsEnabled: given.id_encl === 1,
    requestedEnergyIncludingCarry: given.Q_req,
    waterTemperatureC: given.theta_aval_ecs,
    ambientTemperatureC: given.theta_amb,
    previous: {
      ...owner,
      endHour: 0,
      suppliedEnergy: given.R_fonctecs_1 * 1000 * given.P_ngen,
      runtimeRatio: given.R_fonctecs_1,
      waterTemperatureC: 100,
      lastActiveStandbyLossEnergy: given.Q_P0prev_1
    }
  })
}

// The library knows one heater without a tank and without a pilot light, for natural gas.
const comparable = cases.filter(({ given, readings }) =>
  !readings && given.type_appareil === 'without-tank' && given.type_combustible === 'natural-gas' && given.R_dim === 1 && given.P_veilleuse === 0)
// See the reading exactly-10-kW: the library then wants a certified efficiency.
const withoutDefault = ({ given }) => given.P_ngen === 10 && given.statut_R_pn === 'default'
const calculated = comparable.filter(item => item.expect !== 'refused')

describe('a gas water heater', () => {
  it.each(calculated.filter(item => !withoutDefault(item)))('agrees on $id', ({ given, expect: wanted }) => {
    const found = hour(given)
    near(found.suppliedEnergy, wanted.Q_fou, 'Q_fou')
    near(found.remainingEnergy, wanted.Q_rest, 'Q_rest')
    near(found.runtimeRatio, wanted.R_fonctecs, 'R_fonctecs')
    near(found.gasEnergy, wanted.Q_cons, 'Q_cons')
    near(found.auxiliaryEnergy, wanted.W_aux_pro, 'W_aux_pro')
    near(found.componentAmbientEnergy, wanted.phi_vc, 'phi_vc')
    near(found.effectiveEfficiency, wanted.eta_eff, 'eta_eff')
    near(found.nextState.lastActiveStandbyLossEnergy, wanted.Q_P0prev, 'Q_P0prev')
  })

  it.each(calculated.filter(withoutDefault))('has no default efficiency for $id', ({ given }) => {
    expect(() => hour(given)).toThrow(/10kW/)
  })

  // These conditions have no counterpart in the library: it takes a demand and ignores it while the service is off, and it has words for the others.
  const notAsked = ({ given }) => (given.Q_req > 0 && given.id_encl === 0) || ![0, 1].includes(given.id_encl) || ![0, 1].includes(given.id_pos_gen) ||
    given.id_a_fonctionne_1 === 1 || (given.id_a_fonctionne_1 > 0) !== (given.R_fonctecs_1 > 0)
  // The library does not look at an entered value that a default replaces.
  it.each(comparable.filter(item => item.expect === 'refused' && !notAsked(item)))('refuses $id', ({ given }) => {
    expect(() => hour(given)).toThrow(/request|waterHeater/)
  })
})
