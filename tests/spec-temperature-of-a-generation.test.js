// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { selectHydraulicHeatingTemperature } from '../dist/method/core/generation/hydraulic-heating-temperature.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/temperature-of-a-generation.json', import.meta.url), 'utf8'))
const near = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))
const sum = list => list.reduce((total, part) => total + part, 0)

/** The library has one network. For several we pass the highest of each value (Eqs. 980, 1005 and 1010). */
const run = given => {
  const demand = sum(given.Q_sys_ch)
  const limits = { distributionMaximumC: Math.max(...given.theta_max_ch), generatorMaximumC: 100 }
  return selectHydraulicHeatingTemperature({
    generationId: 'w',
    endHour: 10,
    control: given.id_gestion_ch === 'constant' ? { kind: 'CONSTANT', constantWaterC: given.theta_wm_ch, ...limits } : { kind: 'NETWORK_FOLLOWING', ...limits },
    relaunch: Math.max(...given.i_relance) === 1,
    freshRequest: demand,
    // The library asks for the heat left over, without the demand of this hour.
    priorCarry: Math.max(0, given.Q_req_tot_ar_ch - demand),
    networkMeanC: Math.max(...given.theta_moy),
    previous: { generationId: 'w', endHour: 9, operatingWaterC: given.theta_aval_ch_1 }
  })
}

// The library follows the chosen reading of every ambiguity, so it is not compared with the others.
// It has no function for the average air of several groups, nor one that only names the temperature of hot water.
const water = cases.filter(item => item.expect !== 'refused' && !item.readings && item.given.id_type === 'water')

describe('the temperature at which heaters on water work', () => {
  it.each(water)('$id', ({ given, expect: wanted }) => {
    near(run(given).operatingWaterC, wanted.theta_aval_ch, 'temperature for heating')
  })

  it.each(cases.filter(item => item.id.startsWith('refused-constant')))('$id', ({ given }) => {
    const isLimitOfTheTable = given.id_gestion_ch !== 'constant'
    if (isLimitOfTheTable) expect(() => run(given)).not.toThrow() // It never looks at a constant temperature that is not used.
    else expect(() => run(given)).toThrow()
  })

  it('compares enough cases', () => {
    expect(water.length).toBeGreaterThan(50)
  })
})
