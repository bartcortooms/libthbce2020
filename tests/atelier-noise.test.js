// The noise around a described house: its class, what the form says of it, and the ceilings that follow.
import { describe, expect, it } from 'vitest'
import { closestToOfficialResults, simulate } from '../dist/index.js'
import { computeCpr } from '../dist/method/core/ventilation/bay-opening.js'
import { changesBetween } from '../examples/studio/changes.ts'
import { prepare } from '../examples/studio/compile.ts'
import { declare, describedInputs } from '../examples/studio/model.ts'
import { keptOpen, noises, noiseWords } from '../examples/studio/noise.ts'
import { assumed } from '../examples/studio/own-form.ts'
import { openClimate } from './atelier-year.js'

const house = (own, more = {}) => ({ ...describedInputs({ storeys: 'one', place: '13', ...own }), heat: 'air', water: 'heat-pump', fans: 'none', cooling: false, ...more }),
  category = inputs => declare(inputs).limits.maxima.constraint.category,
  words = (...of) => noiseWords(...of).replace(/\s/g, ' '),
  south = { zone: 'H3', low: true }

describe('The noise around a described house', () => {
  it('is assumed quiet, and counts as assumed until it is answered', () => {
    expect(declare(house({}))).toEqual(declare(house({ noise: 'BR1' })))
    expect(noises.map(noise => declare(house({ noise })).noiseZone)).toEqual(['BR1', 'BR2', 'BR3'])
    expect(assumed(house({ noise: 'BR1' }))).toBe(assumed(house({})) - 1)
    expect(changesBetween(house({}), house({ noise: 'BR3' }))[0].text).toBe('bruit à côté BR1 → BR3')
  })
  it('says how far the method opens the windows', () => {
    for (const noise of ['BR2', 'BR3'])
      expect([12, 23].map(hour => computeCpr(hour, noise, false, true))).toEqual([keptOpen.day, keptOpen.night])
    expect(words('BR2', false, south)).toContain('qu’à 70 % le jour et 30 % la nuit')
    expect(words('BR1', true, south)).toBe('')
  })
  it('puts a cooled house of the south below 400 m in category 2, and says what that moves', () => {
    const cooled = { cooling: true }
    expect(category(house({ noise: 'BR2' }, cooled))).toBe(2)
    for (const other of [house({ noise: 'BR2' }), house({}, cooled), house({ noise: 'BR2', altitude: 'middle' }, cooled), house({ noise: 'BR2', place: '37' }, cooled)])
      expect(category(other)).toBe(1)
    expect(words('BR2', true, south)).toContain('plafonds du Bbio, du Cep et du DH sont plus hauts')
    expect(words('BR2', true, { ...south, low: false })).toContain('le plafond du Bbio est plus haut')
    expect(words('BR2', true, { ...south, zone: 'H2b' })).toContain('les plafonds ne changent pas')
  })
  it('has the ceilings that the text gives to category 2', { timeout: 60000 }, async () => {
    // No year of comfort or energy is needed for a ceiling. 1850 is the DH ceiling of category 2.
    const ceilings = []
    for (const own of [{}, { noise: 'BR3' }]) {
      const inputs = house(own, { cooling: true }),
        declared = declare(inputs),
        { limits } = await simulate(closestToOfficialResults(prepare(declared, await openClimate(inputs, declared))), { indicators: ['bbio'] })
      ceilings.push(limits)
    }
    expect(ceilings.map(({ dh }) => dh.value.dhMaxRaw)).toEqual([1250, 1850])
    // A tenth of the base values 63, 75 and 55 is added to the ceilings of Bbio, Cep and Cep,nr.
    const [quiet, noisy] = ceilings.map(({ maxima }) => ['bbio', 'cep', 'cepNr'].map(key => maxima.value[key].raw))
    expect(noisy.map((value, i) => Number((value - quiet[i]).toFixed(6)))).toEqual([6.3, 7.5, 5.5])
  })
})
