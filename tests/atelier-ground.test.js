// What a visitor says of a heat pump on the ground: the machine, the probe and the ground of a described house.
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
import { figuresOf } from '../examples/studio/figures.ts'
import { groundKeys, groundTrouble, groundValues, looksRunning } from '../examples/studio/ground-values.ts'
import { declare, describedInputs } from '../examples/studio/model.ts'
import { assumed } from '../examples/studio/own-form.ts'
import { groundOf } from '../examples/studio/own-ground.ts'
import { signature } from '../examples/studio/options.ts'
import { describedBy, read, write } from '../examples/studio/own.ts'
import { readStudy, snapshot } from '../examples/studio/studies.ts'
import { openClimate } from './atelier-year.js'

const house = (own = {}, heat = 'ground-cooled') => ({
    ...describedInputs({ storeys: 'two', ...own }),
    ...{ heat, water: 'same', fans: 'none', cooling: false }
  }),
  machine = inputs => declare(inputs).installation.hp

describe('Your probe and your heat pump', () => {
  it('leaves a house as it was until something is said', () => {
    const { heating, ecs, groundSource, groundCooling } = machine(house())
    expect(heating.performance.cop).toEqual([[4.5, 5], [3.5, 4]]) // prettier-ignore
    expect(ecs.performance.cop).toEqual([[3]])
    expect(groundSource).toMatchObject({ minimumGroundC: 10, maximumGroundC: 12, totalLengthM: 100 })
    expect(groundCooling).toMatchObject({ supplyWaterC: 18, warmestGroundWaterC: 16 })
    expect(write(read('{"width":9}'))).toBe('{"width":9}')
  })
  it('gives the COP of the data sheet to heating alone, with the same heat out of the machine', () => {
    const { heating, ecs } = machine(house({ pumpCop: 5.4 })),
      { cop, absorbedPowerW } = heating.performance
    expect(cop.flat().map(value => Number(value.toFixed(6)))).toEqual([5.4, 6, 4.2, 4.8])
    // 4.5 × 1,100 W, 5 × 1,100, 3.5 × 1,400 and 4 × 1,400 in the example.
    expect(cop.flat().map((value, i) => Math.round(value * absorbedPowerW.flat()[i]))).toEqual([4950, 5500, 4900, 5600])
    expect(ecs.performance).toEqual(machine(house()).ecs.performance)
  })
  it('assumes what is left beside what is given', () => {
    expect(groundValues({ floorWater: 20 }).floorLimit).toBe(18)
    expect(groundValues({ floorWater: 20, floorLimit: 17 }).floorLimit).toBe(17)
    expect(groundValues({ groundWinter: 13 }).groundSummer).toBe(15)
    expect(groundValues({ groundSummer: 11 }).groundWinter).toBe(9)
    // Alone, a warm limit brings warmer water for the floor.
    expect(groundTrouble({ floorLimit: 19 })).toBeUndefined()
    const { groundSource, groundCooling } = machine(house({ probeM: 180, groundWinter: 12, floorWater: 20 }))
    expect(groundSource).toMatchObject({ minimumGroundC: 12, maximumGroundC: 14, totalLengthM: 180 })
    expect(groundCooling).toMatchObject({ supplyWaterC: 20, warmestGroundWaterC: 18 })
  })
  it('asks what moves a figure of this house, and counts it as assumed until it is given', () => {
    const floor = { areaM2: 60, shutters: true }
    expect(groundKeys('ground', {}, floor)).toEqual(['pumpCop', 'groundWinter', 'groundSummer', 'probeM'])
    // Cold ground and a long probe stay far below the limit. A shorter probe or warmer ground does not.
    expect(groundKeys('ground-cooled', { probeM: 200 }, floor)).not.toContain('floorLimit')
    expect(groundKeys('ground-cooled', { probeM: 200, floorLimit: 15 }, floor)).toContain('floorLimit')
    expect(groundKeys('ground-cooled', { groundSummer: 14 }, floor)).toContain('floorLimit')
    // Without shutters, or with colder water, more heat goes into the ground.
    for (const [said, shutters] of [[{ floorWater: 17, floorLimit: undefined, probeM: 100 }, true], [{ probeM: 100 }, false]])
      expect(groundKeys('ground-cooled', said, { areaM2: 60, shutters })).toContain('floorLimit')
    expect(groundKeys('ground-cooled', { probeM: 100 }, floor)).not.toContain('floorLimit')
    const start = assumed(house({}, 'ground'))
    // The heat pump on the air has three questions of its own in their place.
    expect(assumed(house({}, 'pump'))).toBe(start - 4 + 3)
    expect(assumed(house({ pumpCop: 4.8, probeM: 150 }, 'ground'))).toBe(start - 2)
    // Beside another heating they are not asked, and the example is known in full.
    expect(assumed(house({ pumpCop: 4.8 }, 'pump'))).toBe(start - 4 + 3)
    expect(assumed({ ...example, heat: 'ground', water: 'same' })).toBe(0)
  })
  it('refuses values that do not go together in a file, with a sentence', () => {
    expect(() => read('{"groundWinter":14,"groundSummer":12}')).toThrow(/plus froid en fin d’été/)
    expect(() => read('{"floorWater":17,"floorLimit":18}')).toThrow(/plus froide que celle du plancher/)
    expect(() => read('{"pumpCop":45}')).toThrow(/COP à 0\/35 °C \(pumpCop\).*de 2,5 à 7/)
    const inputs = house({ pumpCop: 4.85, groundSummer: 13.3, floorWater: 17.4 }),
      saved = snapshot(true, { inputs, fig: 'cep', near: 0, hour: null })
    expect(describedBy(readStudy(saved, true).current).own).toMatchObject({ pumpCop: 4.85, groundSummer: 13.3 })
    expect(signature(inputs)).not.toBe(signature(house()))
  })
  it('knows the temperatures of a running machine', () => {
    expect(looksRunning({})).toBe(false)
    expect(looksRunning({ pumpCop: 5 })).toBe(false)
    expect(looksRunning({ groundWinter: 11, groundSummer: 13 })).toBe(false)
    expect(looksRunning({ groundWinter: 4 })).toBe(true)
    expect(looksRunning({ groundWinter: 9, groundSummer: 15 })).toBe(true)
  })
  it('names what is given in the setting, its note and a comparison', () => {
    const inputs = house({ pumpCop: 4.8, probeM: 150 }),
      all = house({ pumpCop: 4.8, probeM: 150, groundWinter: 11, groundSummer: 12, floorWater: 19, floorLimit: 17 })
    expect(equipmentWords('heat', house())[1]).toContain('sonde de 100 m, valeurs supposées')
    expect(equipmentWords('heat', inputs)[1]).toContain('sonde de 150 m, valeurs en partie supposées')
    expect(equipmentWords('heat', all)[1]).toMatch(/à 19 °C l’été, sonde de 150 m\s*(;|$)/)
    expect(noteUnder('heat', all, () => {})).not.toContain('supposé')
    expect(noteUnder('heat', { ...inputs, heat: 'ground' }, () => {})).toContain('une sonde de 150 m')
    const [change, ...others] = changesBetween(house(), inputs)
    expect(others).toEqual([])
    expect(change.back).toEqual({ own: house().own })
    expect(change.text.replace(/\s/g, ' ')).toBe('COP à 0/35 °C 4,5 → 4,8 ; Longueur de sonde, en tout 100 → 150')
  })
  it('cools both storeys with the values given, and more pipes', { timeout: 90000 }, async () => {
    const own = { pumpCop: 5.1, probeM: 160, groundWinter: 12, groundSummer: 14, floorWater: 19, floorLimit: 16.5 },
      inputs = house({ ...own, heatedFloors: 'both' }),
      { floors } = describedBy(inputs),
      declared = declare(inputs),
      [slab, both] = [declare(house(own)), declared].map(({ installation }) => installation.hp)
    // What is given stays, and what grows with the area does so beside it.
    expect(both.groundSource).toEqual(slab.groundSource)
    expect(both.groundCooling).toMatchObject({ supplyWaterC: 19, warmestGroundWaterC: 16.5 })
    for (const pick of [cooling => cooling.floor.exchangeWPerK, cooling => cooling.exchanger.groundFlowM3PerHour])
      expect(pick(both.groundCooling) / pick(slab.groundCooling)).toBeCloseTo((floors[0] + floors[1]) / floors[0], 2)
    // Twice the floor brings the water of the probe near the limit with ground that leaves the slab alone far below it.
    const cold = { probeM: 140, groundSummer: 12 }
    expect(groundOf(house(cold)).keys).not.toContain('floorLimit')
    expect(groundOf(house({ ...cold, heatedFloors: 'both' })).keys).toContain('floorLimit')
    const study = closestToOfficialResults(prepare(declared, await openClimate(inputs, declared))),
      { cep, dh } = figuresOf(await simulate(study, { indicators: ['dh', 'finalEnergy', 'cep', 'cepNr'] })).values,
      fast = (await loadFast(new Uint8Array(readFileSync(new URL('../fast/thbce.wasm', import.meta.url))))).cep(study)
    expect(fast.refused).toBeUndefined()
    expect(fast.cep).toBeCloseTo(cep, 2)
    expect(Math.abs(fast.dh - dh)).toBeLessThan(0.5)
  })
})
