// What a visitor knows of the products of a described house: the data sheet of a heat pump on outdoor air, and the
// certificate of an exchanger.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { closestToOfficialResults, simulate } from '../dist/index.js'
import { loadFast } from '../fast/index.js'
import { changesBetween } from '../examples/studio/changes.ts'
import { prepare } from '../examples/studio/compile.ts'
import { noteUnder } from '../examples/studio/equipment-notes.ts'
import { equipmentWords } from '../examples/studio/equipment.ts'
import { example } from '../examples/studio/example-house.ts'
import { exchangerValues, sharesOf } from '../examples/studio/exchanger.ts'
import { figuresOf } from '../examples/studio/figures.ts'
import { countedCop, machineValues } from '../examples/studio/machine-values.ts'
import { declare, describedInputs } from '../examples/studio/model.ts'
import { assumed } from '../examples/studio/own-form.ts'
import { read } from '../examples/studio/own.ts'
import { usualPumps, volumeL } from '../examples/studio/own-water.ts'
import { missedHeat } from '../examples/studio/product-words.ts'
import { testOf } from '../examples/studio/water-test.ts'
import { openClimate } from './atelier-year.js'

const house = (own = {}, more = {}) => ({
    ...describedInputs({ storeys: 'two', ...own }),
    ...{ heat: 'pump', water: 'same', fans: 'none', cooling: false, ...more }
  }),
  installed = inputs => declare(inputs).installation,
  spaced = text => text.replace(/\s/g, ' ')

describe('The data sheet of a heat pump on outdoor air', () => {
  it('assumes what the machines of the page have', () => {
    const { airCop, airKw, tapCop, splitCop, splitKw } = machineValues({}),
      { heating } = installed(house()).hp,
      split = heat => installed(house({}, { heat, water: 'heat-pump' })).heatPump.heating.performance
    expect(heating.performance).toMatchObject({ cop: [[airCop]], nominalHeatingPowerAt7W: airKw * 1000 })
    expect(usualPumps.heating.test.cop).toBe(tapCop)
    // The default of the method is no COP of a data sheet.
    expect(splitCop).toBe(0)
    expect([[0], [3], [5], [5, 'certified'], [0, 'certified']].map(of => Number(countedCop(...of).toFixed(6)))).toEqual([2.8, 2.4, 3.5, 5, 2.8])
    expect(split('air')).toMatchObject({ kind: 'SOURCE_DEFAULT_COP', nominalHeatingPowerAt7W: splitKw * 1000 })
    expect(split('air-living').nominalHeatingPowerAt7W).toBe(machineValues({}, 'air-living').splitKw * 1000)
  })
  it('gives the machine that is on the sheet to the calculation', () => {
    const { heating, ecs } = installed(house({ airCop: 5, airKw: 8 })).hp
    expect(heating.performance).toMatchObject({ cop: [[5]], absorbedPowerW: [[1600]], nominalHeatingPowerAt7W: 8000, performanceStatus: [['CERTIFIED']] })
    expect(ecs).toEqual(installed(house()).hp.ecs)
    // Beside another water heater the same machine stands elsewhere, and makes no hot water.
    const alone = installed(house({ airCop: 5, tapCop: 3.5 }, { water: 'heat-pump' }))
    expect(alone.heatingGenerator.performance).toMatchObject({ cop: [[5]], absorbedPowerW: [[1100]] })
    expect(alone.domesticHotWater).toEqual(installed(house({}, { water: 'heat-pump' })).domesticHotWater)
    expect(installed(house({ splitCop: 4, splitKw: 5 }, { heat: 'air', water: 'heat-pump' })).heatPump.heating.performance)
      .toEqual({ kind: 'DECLARED_COP', declaredCopPivot: 4, absorbedPowerPivotW: 1250, nominalHeatingPowerAt7W: 5000 })
    expect(installed(house({ splitCop: 4, splitKw: 5, splitProof: 'certified' }, { heat: 'air', water: 'heat-pump' })).heatPump.heating.performance)
      .toMatchObject({ kind: 'MEASURED_CELLS', cop: [[4]], absorbedPowerW: [[1250]], performanceStatus: [['CERTIFIED']], nominalHeatingPowerAt7W: 5000 })
    // The assumed machines on water are certified, so only the other answer changes them, in both uses.
    const own = { airCop: 5, airKw: 8 }, sure = installed(house(own)).hp, unsure = installed(house({ ...own, airProof: 'declared' })).hp
    expect(installed(house({ airProof: 'certified' }))).toEqual(installed(house()))
    expect(unsure.heating.performance).toEqual({ kind: 'DECLARED_COP', declaredCopPivot: 5, absorbedPowerPivotW: 1600, nominalHeatingPowerAt7W: 8000 })
    expect(unsure.ecs.performance).toEqual({ kind: 'DECLARED_COP', declaredCopPivot: sure.ecs.performance.copPivot, absorbedPowerPivotW: sure.ecs.performance.absorbedPowerPivotW })
    // Another size of the unit alone takes its electricity along.
    expect(installed(house({ splitKw: 8 }, { heat: 'air', water: 'heat-pump' })).heatPump.heating.performance)
      .toEqual({ kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 2500, nominalHeatingPowerAt7W: 8000 })
    // What another machine has on its sheet stays out of this one.
    expect(installed(house({ airCop: 5 }, { heat: 'ground' }))).toEqual(installed(house({}, { heat: 'ground' })))
  })
  it('finds the COP of the hot water test again', () => {
    const { copPivot: cop, absorbedPowerPivotW: absorbedW } = installed(house({ tapCop: 3.45 })).hp.ecs.performance,
      { machine: { loss }, test } = usualPumps.heating,
      found = testOf({ cop, absorbedW, loss }, test.waterC)
    expect(volumeL).toBe(200)
    expect(found.cop).toBeCloseTo(3.45, 2)
    expect(found.heatingMin).toBeCloseTo(test.heatingMin, 0)
  })
  it('asks what its sheet prints, and counts it as assumed until it is given', () => {
    const count = (own, more) => assumed(house(own, more))
    expect(count()).toBe(count({ airCop: 5, airKw: 8, tapCop: 3.2, airProof: 'certified' }) + 4)
    // The certificate of a split is asked once there is a COP.
    const split = { heat: 'air', water: 'heat-pump' }
    expect([{ splitProof: 'certified' }, { splitCop: 4 }, { splitCop: 4, splitProof: 'certified' }].map(own => count(own, split) - count({}, split))).toEqual([0, 0, -1])
    expect(count({}, { water: 'heat-pump' }) - count({ airCop: 5, tapCop: 3.2 }, { water: 'heat-pump' })).toBe(1)
    expect(count({ airCop: 5 }, { heat: 'gas' })).toBe(count({}, { heat: 'gas' }))
    expect(assumed({ ...example, heat: 'pump', water: 'same' })).toBe(0)
    expect(() => read('{"airCop":185}')).toThrow(/COP de chauffage à 7\/35 °C \(airCop\).*de 2,5 à 6,5/)
  })
  it('names what is given in the setting and in a comparison', () => {
    const words = (own, more) => spaced(equipmentWords('heat', house(own, more))[1]),
      split = { heat: 'air', water: 'heat-pump' }
    expect(words({ airCop: 5.05, airKw: 8 })).toContain('COP 5,05 certifié à 7/35 °C, 8 kW')
    expect(words({ splitCop: 4.2 }, split)).toContain('split de 4 kW, COP 4,2 déclaré à 7/20 °C')
    expect(words({ splitCop: 4.2, splitProof: 'certified' }, split)).toContain('COP 4,2 certifié à 7/20 °C')
    expect(words({ airProof: 'declared' })).toContain('COP 4,5 déclaré à 7/35 °C')
    expect(words({ splitKw: 5 }, split)).toContain('split de 5 kW, COP par défaut de la méthode')
    const [change, ...others] = changesBetween(house(), house({ airCop: 5.05, airKw: 8 }))
    expect(others).toEqual([])
    expect(spaced(change.text)).toBe('COP de chauffage à 7/35 °C 4,5 → 5,05 ; Puissance de chauffage à 7/35 °C 5,5 → 8')
    expect(spaced(changesBetween(house({}, split), house({ splitCop: 4 }, split))[0].text)).toBe('COP de chauffage à 7/20 °C par défaut → 4')
  })
  it('says that a small machine leaves heat out, which makes the Cep look good', () => {
    // 10 Wh are left over in the third hour and never come.
    const energy = { owed: [0, 30, 10, 0], carried: [0, 0, 30, 0], given: [100, 70, 120, 100] },
      note = curves => noteUnder('heat', house({ airKw: 2 }), () => {}, undefined, { curves })
    expect(missedHeat(energy)).toBeCloseTo(10 / 400, 12)
    expect(spaced(note({ energy }))).toContain('3 % de la chaleur demandée n’arrive jamais')
    expect(note({ energy: { ...energy, owed: [0, 30, 0, 0] } })).toBeNull()
    expect(note({})).toBeNull()
  })
  it('calculates it as the library does', { timeout: 90000 }, async () => {
    const fast = await loadFast(new Uint8Array(readFileSync(new URL('../fast/thbce.wasm', import.meta.url)))),
      studyOf = async inputs => {
        const declared = declare(inputs)
        return closestToOfficialResults(prepare(declared, await openClimate(inputs, declared)))
      },
      study = await studyOf(house({ airCop: 5.05, airKw: 7, tapCop: 3.3, exchanger: 'certified', recovered: 86.5 }, { vent: 'recovery' })),
      { cep } = figuresOf(await simulate(study, { indicators: ['dh', 'finalEnergy', 'cep', 'cepNr'] })).values,
      quick = fast.cep(study)
    expect(quick.refused).toBeUndefined()
    expect(quick.cep).toBeCloseTo(cep, 2)
    // Without a certificate more electricity is needed, for a machine on water and for a split, alone in the living room or not.
    for (const [own, more] of [[{ airCop: 5, airProof: 'declared' }], [{ airCop: 5, airProof: 'declared' }, { heat: 'floor' }], [{ splitCop: 4, splitProof: 'declared' }, { heat: 'air', water: 'heat-pump' }], [{ splitCop: 4, splitKw: 7, splitProof: 'declared' }, { heat: 'air-living', water: 'heat-pump' }]]) {
      const [declared, certified] = [own, Object.fromEntries(Object.entries(own).map(([key, value]) => [key, value === 'declared' ? 'certified' : value]))].map(own => studyOf(house(own, more))),
        [without, withOne] = [fast.cep(await declared), fast.cep(await certified)]
      expect([without.refused, withOne.refused]).toEqual([undefined, undefined])
      expect(withOne.cep).toBeLessThan(without.cep)
    }
  })
})

describe('The certificate of an exchanger', () => {
  const recovery = own => house(own, { vent: 'recovery' }),
    exchanger = own => declare(recovery(own)).ventilation.exchanger
  it('counts half without one, and says it for every house', () => {
    const { efficiencyStatus, efficiency } = exchanger()
    expect(efficiencyStatus).toBe('DECLARED')
    expect(sharesOf(exchangerValues({}))).toEqual({ announced: 100 * efficiency, counted: 50 })
    for (const inputs of [recovery(), { ...example, vent: 'recovery' }]) {
      expect(spaced(equipmentWords('vent', inputs)[1])).toContain('échangeur annoncé à 75 %, compté à 50 %')
      expect(spaced(noteUnder('vent', inputs, () => {}))).toContain('Sans certificat, la méthode ne compte que 50 %')
    }
  })
  it('takes its percentage in full, and asks it only then', () => {
    expect(exchanger({ exchanger: 'certified', recovered: 86.5 })).toMatchObject({ efficiencyStatus: 'CERTIFIED', efficiency: 0.865 })
    expect(exchanger({ exchanger: 'declared', recovered: 86.5 })).toEqual(exchanger())
    expect(assumed(recovery({ exchanger: 'declared' }))).toBe(assumed(recovery()) - 1)
    expect(assumed(recovery({ exchanger: 'certified' }))).toBe(assumed(recovery()))
    expect(assumed(recovery({ exchanger: 'certified', recovered: 86.5 }))).toBe(assumed(recovery()) - 1)
    expect(assumed(house({ exchanger: 'certified' }, { vent: 'hygro' }))).toBe(assumed(house({}, { vent: 'hygro' })))
    const given = recovery({ exchanger: 'certified', recovered: 86.5 })
    expect(spaced(equipmentWords('vent', given)[1])).toContain('échangeur certifié à 86,5 %')
    expect(noteUnder('vent', given, () => {})).toBeNull()
    expect(spaced(changesBetween(recovery(), given)[0].text)).toBe('Échangeur certifié non → oui ; Efficacité certifiée 75 → 86,5')
  })
})
