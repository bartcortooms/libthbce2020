// A split of a house whose COP or EER is certified, tested, declared or unknown (Annexe III §8.23.3.3.1.2, Eq. 1238, p. 763).
// The spec tests check the whole table. This is the way from the declaration of a house to it, in both calculations.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, exampleHouse, simulate } from '../dist/index.js'
import { loadFast } from '../fast/index.js'
import { openClimate } from './atelier-year.js'

const measured = (coefficient, outdoor, indoor, value, watts, status) => ({ kind: 'MEASURED_CELLS', outdoorAirTemperaturesC: outdoor, indoorAirTemperaturesC: [indoor],
    [coefficient]: [value], absorbedPowerW: [watts], performanceStatus: [value.map(() => status)] }),
  heats = (value, status, outdoor = [7], watts = [1250]) => ({ ...measured('cop', outdoor, 20, value, watts, status), nominalHeatingPowerAt7W: 4000 }),
  cools = (value, status) => measured('eer', [35], 27, [value], [1200], status),
  houseWith = (heating, cooling) => {
    const house = exampleHouse('air-air'), { heatPump } = house.installation
    if (heating) heatPump.heating.performance = heating
    if (cooling) heatPump.cooling.performance = cooling
    return house
  }
let climate, fast
const study = (...of) => compile(houseWith(...of), climate),
  cep = (...of) => { const { cep, refused } = fast.cep(study(...of)); expect(refused).toBeUndefined(); return cep }
beforeAll(async () => {
  climate = await openClimate({ zone: 'H2b', future: 'now' }, exampleHouse('air-air'))
  fast = await loadFast(new Uint8Array(readFileSync(new URL('../fast/thbce.wasm', import.meta.url))))
})

describe('The proof of a COP and an EER of a split', () => {
  it('counts a certified value in full, and a tested one for 0.9', () => {
    // The default counts 0.8 × 3.5 = 2.8 and 0.8 × 2.7 = 2.16, and all three complete the table with the same ratios.
    const usual = cep()
    expect(cep(heats([2.8], 'CERTIFIED'), cools(2.16, 'CERTIFIED'))).toBeCloseTo(usual, 9)
    expect(cep(heats([2.8 / 0.9], 'JUSTIFIED'), cools(2.4, 'JUSTIFIED'))).toBeCloseTo(usual, 9)
    // A declared value counts for 0.8, so 3.5 declared is the same again. Above 3.5 / 0.8 more COP brings nothing.
    const declared = declaredCopPivot => ({ kind: 'DECLARED_COP', declaredCopPivot, absorbedPowerPivotW: 1250, nominalHeatingPowerAt7W: 4000 })
    expect(cep(declared(3.5))).toBeCloseTo(usual, 9)
    expect(cep(declared(6))).toBeCloseTo(cep(heats([3.5], 'CERTIFIED')), 9)
    expect(cep(heats([4.8], 'CERTIFIED'))).toBeLessThan(cep(declared(6)))
    expect(cep(undefined, cools(3.2, 'CERTIFIED'))).toBeLessThan(usual)
  })
  it('gives the same Cep as the library, with a second value at −7 °C', { timeout: 60000 }, async () => {
    const of = [heats([3, 4.6], 'CERTIFIED', [-7, 7], [1180, 870]), cools(3.4, 'JUSTIFIED')]
    const report = await simulate(study(...of), { indicators: ['dh', 'finalEnergy', 'cep'] })
    expect(cep(...of)).toBeCloseTo(report.cep.value, 6)
  })
  it('refuses at the field what is not a measured value of the table', () => {
    const refusal = (...of) => { try { study(...of) } catch (error) { return JSON.stringify(error.reasons ?? error.issues ?? error.message) + error.message } return '' }
    expect(refusal(heats([3], 'CERTIFIED', [2]))).toMatch(/performance\.outdoorAirTemperaturesC requires a printed selection/)
    expect(refusal(heats([3], 'DECLARED'))).toMatch(/CERTIFIED or JUSTIFIED/)
    expect(refusal(undefined, { ...cools(3, 'CERTIFIED'), absorbedPowerPivotW: 1200 })).toMatch(/cooling\.performance\.absorbedPowerPivotW/)
    expect(refusal({ kind: 'SOURCE_DEFAULT_COP', cop: [[4]], absorbedPowerPivotW: 1250, nominalHeatingPowerAt7W: 4000 })).toMatch(/heating\.performance\.cop/)
  })
})
