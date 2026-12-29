// AMB-315 to AMB-317: what the text does not say about the first hour and the last hours of the year.
import { describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('electric'), climate = teachingClimate(siteOf(house)), whole = declaration(compile(house, climate))
const yearOf = study => simulate(study, { indicators: ['cep'], hours: 'all' })

describe('the ends of the year', () => {
  it('uses none of the hours after 31 December for the heating clock (AMB-317)', async () => {
    const other = declaration(compile(house, climate))
    other.installation.house.thc.heatingScenarioTail.selectors = [1, -1, 0, 1, 1, 0]
    const [first, second] = [await yearOf(compileDeclaration(whole, climate)), await yearOf(compileDeclaration(other, climate))]
    expect(second.cep.value).toBe(first.cep.value)
    expect(second.hours.energy.at(-1)).toEqual(first.hours.energy.at(-1))
  }, 60000)

  it('warms the rooms in the first hour with what a tank at 50 °C loses in an hour (AMB-316)', async () => {
    const { hours: { comfort: [{ hotWaterRecovery }] } } = await simulate(compileDeclaration(whole, climate), { indicators: ['dh'], hours: 'all' })
    // Table 282, an electric tank of 200 litres that stands: 0.224 + 0.0663 × 200^(2/3) kWh a day at 45 K. The room around it is at 23 °C.
    const lossWK = 1000 * (0.224 + 0.0663 * 200 ** (2 / 3)) / 24 / 45
    expect(hotWaterRecovery.convectiveW).toBeCloseTo(0.6 / 2 * lossWK * (50 - 23), 9)
    expect(hotWaterRecovery.radiativeW).toBe(hotWaterRecovery.convectiveW)
  }, 60000)
})
