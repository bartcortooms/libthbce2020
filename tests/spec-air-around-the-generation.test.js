// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { gasHeatingAmbient } from '../dist/method/simulation/gas-radiator-heating.js'
import { sharedGasGenerationAmbient } from '../dist/method/simulation/shared-gas-radiator-heating.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/air-around-the-generation.json', import.meta.url), 'utf8'))
const near = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

// The library calculates this only for gas boilers that never cool, so the cases with cooling are not compared, nor
// those with shared solar collectors.
const comparable = cases.filter(item => !item.readings && item.expect !== 'refused' && item.given.Aut_fr === 0 && item.given.collecteurs_partages === 'no')

describe('the air around the generation', () => {
  it.each(comparable)('agrees on $id', ({ given, expect: wanted }) => {
    const installation = {
      generator: { location: given.position === 'inside' ? 'HEATED_VOLUME' : 'UNHEATED' },
      unheatedBufferFactor: given.b_therm ?? 0
    }
    near(gasHeatingAmbient(installation, given.Aut_ch === 1, given.theta_ext ?? 0), wanted.theta_amb, 'heating only')
    near(sharedGasGenerationAmbient(installation, given.Aut_ch === 1, given.theta_ext ?? 0), wanted.theta_amb, 'heating and hot water')
  })
})
