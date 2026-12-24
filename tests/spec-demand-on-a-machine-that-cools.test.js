// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateAirToAirReversibleHour, prepareAirToAirReversible } from '../dist/method/core/generation/air-to-air-cooling.js'
import { closeCooledGroupHour, thcEffectiveSeasonType } from '../dist/method/simulation/residential-thc-hour.js'

const read = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const machines = read('demand-on-a-machine-that-cools')
const generations = read('demand-and-temperature-for-cooling')
const near = (got, wanted, name) => expect(Math.abs(got - wanted), name).toBeLessThanOrEqual(machines.absolute * Math.max(1, Math.abs(wanted)))

const owner = { generatorId: 'machine', generationId: 'generation', groupId: 'group' }
const compressor = { kind: 'ON_OFF', emitterTypology: 4 }
const limits = { selector: 'NONE' }
const machine = prepareAirToAirReversible({
  ...owner,
  kind: 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE',
  service: 'HEATING_AND_COOLING',
  category: 'REVERSIBLE',
  technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR',
  indoorUnits: 'NON_DUCTED',
  outdoorUnit: 'NON_DUCTED',
  identicalMachines: 1,
  idleRatio: { status: 'SOURCE_DEFAULT' },
  heating: { compressor, limits, performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 1000, nominalHeatingPowerAt7W: 3000 } },
  cooling: { compressor, limits, nominalCoolingPowerW: 3000, performance: { kind: 'SOURCE_DEFAULT_EER', absorbedPowerPivotW: 1000 } }
})
const hourOf = (given, asked = given.Q_req_tot_ar_fr) => calculateAirToAirReversibleHour(machine, {
  ...owner,
  endHour: 1,
  seasonType: thcEffectiveSeasonType(given.Aut_ch === 1, given.Aut_fr === 1),
  outdoorAirC: given.Aut_fr === 1 ? 30 : 5,
  heatingRequestIncludingCarry: 500,
  heatingIndoorAirC: 20,
  coolingRequestIncludingCarry: asked,
  coolingIndoorAirC: 26
})

// The library has one reversible machine that is alone in its generation, without hot water.
const alone = machines.cases.filter(({ given: g, expect: wanted, readings }) => wanted !== 'refused' && !readings &&
  g.id_priorite_fr_autre.length === 0 && g.R_dim === 1 && g.R_fonctecs === 0 && g.id_fougen === 'heating-and-cooling')

describe('a machine that cools', () => {
  it.each(alone)('$id', ({ given, expect: wanted }) => {
    const hour = hourOf(given)
    expect(hour.coolingCalled).toBe(wanted.i_a_refroidi === 1)
    expect(hour.cooling.suppliedEnergy > 0).toBe(wanted.Q_req > 0)
    expect(hour.heating.suppliedEnergy > 0).toBe(given.Aut_ch === 1 && wanted.i_a_refroidi === 0)
    if (given.Q_req_tot_ar_fr === 0) expect(hour.cooling.auxiliaryEnergy > 0).toBe(wanted.appel === 1)
  })
})

// It carries over what was not given, and asks for the sum in the next hour.
const carried = generations.cases.filter(({ expect: wanted, readings }) => wanted !== 'refused' && !readings && wanted.Q_req_tot_ar_fr !== undefined && wanted.Q_rep_fr_1 !== undefined)

describe('cold that is left over', () => {
  it.each(carried)('$id', ({ expect: wanted }) => {
    let asked
    const { state } = closeCooledGroupHour({
      opened: { effectiveCooling: { authorized: true }, relaunch: {} },
      effectiveHeatingAuthorized: false,
      emission: { emitterEnergyRequest: wanted.Q_req_tot_sr_fr },
      previous: { carry: { remainingEnergy: wanted.Q_rep_fr_1 }, undersizedHours: 0 },
      owner,
      generate: request => {
        asked = request.requestedEnergyIncludingCarry
        return { cooling: hourOf({ Aut_ch: 0, Aut_fr: 1 }, asked).cooling, diagnostics: {} }
      }
    })
    near(asked, wanted.Q_req_tot_ar_fr, 'Q_req_tot_ar_fr')
    near(state.carry.remainingEnergy, asked - hourOf({ Aut_ch: 0, Aut_fr: 1 }, asked).cooling.suppliedEnergy, 'left over')
  })
})
