// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { resolveDhSingleHeatingEmitter } from '../dist/method/core/thermal-model/dh-heating-emission.js'
import { resolveThCCoolingEmitter } from '../dist/method/core/thermal-model/thc-cooling-emission.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/fans-of-the-emitters.json', import.meta.url), 'utf8'))

// One emitter for the whole group that the library accepts, apart from its fans.
const WHOLE_GROUP = { ceilingBand: 'BELOW_4', servedAreaRatio: 1, servedEnergyRatio: 1, complementaryEmitters: 'NONE', backLoss: 'NONE', servedAreasM2: [80] }
const temporalControl = { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' }
const heating = localFans => ({ ...WHOLE_GROUP, kind: 'SINGLE_NON_DUCTED_AIR', spatialClass: 'B2', temporalControl, presenceDetection: 'NONE', localFans })
const cooling = localFans => ({ ...WHOLE_GROUP, kind: 'SINGLE_NON_DUCTED_AIR_COOLING', spatialClass: 'B', temporalControl, localFans })

// The library has no fans in emitters. It must refuse an emitter that has one, and may leave the electricity out for all others.
describe('fans inside the emitters of a group', () => {
  const controls = [...new Set(cases.flatMap(({ given }) => given.Gest_VCV))]

  it.each(controls.filter(control => control !== 'none'))('are refused with the control %s', control => {
    expect(() => resolveDhSingleHeatingEmitter(heating(control))).toThrow(/fan/i)
    expect(() => resolveThCCoolingEmitter(cooling(control))).toThrow(/fan/i)
  })

  it('are accepted if there are none, and these use nothing', () => {
    expect(controls).toContain('none')
    expect(() => resolveDhSingleHeatingEmitter(heating('NONE'))).not.toThrow()
    expect(() => resolveThCCoolingEmitter(cooling('NONE'))).not.toThrow()
    for (const { given, expect: wanted } of cases.filter(item => item.expect !== 'refused')) {
      given.Gest_VCV.forEach((control, i) => control === 'none' && expect(wanted.W_vent_loc[i]).toBe(0))
    }
  })
})
