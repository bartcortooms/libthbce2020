// AMB-350: a study file with heat pumps that only heat the rooms through water, and electric towel rails beside them. The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeZones, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { floorsInTwoZones, heatedFloors } from './rsee-heated-floors.js'
import { codes, component, replaced } from './rsee-homes.js'

const all = { indicators: ['dh', 'finalEnergy', 'cep'], hours: 'all' }
const read = xml => { const found = importRseeEnergy(xml); expect(codes(found.blockers)).toEqual([]); return found }
const blockersOf = xml => codes(importRseeEnergy(xml).blockers)
const heatingOf = xml => component(read(xml).declaration, 'heating').installation
const run = async ({ declaration }) => {
  const report = await simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), all)
  for (const key of ['dh', 'finalEnergy', 'cep']) expect(report[key], JSON.stringify(report[key]).slice(0, 400)).toMatchObject({ status: 'computed' })
  return report
}

describe('heated floors on machines for the whole building', () => {
  it('keep the machines and the common pipes whole, and the circuit of one flat', () => {
    const found = read(heatedFloors(4)), { generator, emitter, hydraulic, generationControl, homes } = component(found.declaration, 'heating').installation
    expect(codes(found.mapped)).toEqual(expect.arrayContaining(['HEATING_PUMP', 'HEATED_FLOOR', 'SHARED_HEATING_PIPES']))
    expect(homes).toBe(4)
    // 4.6 · 2 kW at 7 °C and 32.5 °C.
    expect(generator).toMatchObject({ identicalMachines: 2, performance: { nominalHeatingPowerAt7W: 9200, meanWaterTemperaturesC: [32.5], cop: [[4.6]] }, idleRatio: { ratio: 0.01 }, compressor: { emitterTypology: 3 } })
    expect(emitter).toMatchObject({ kind: 'SINGLE_HYDRONIC_UNDERFLOOR', floorInertia: 'LOW_INERTIA', backLoss: { boundary: 'HEATED_ADJACENT' }, temporalControl: { status: 'CERTIFIED', variationK: 0.6 } })
    expect(hydraulic).toMatchObject({ nominalFlowM3PerHour: 0.8, nominalEmitterDropK: 5, flowControl: 'VARIABLE', pumpControl: 'VARIABLE_REDUCED_PRESSURE', feeder: { heatedLengthM: 40, heatedLinearUWattsPerMK: 0.24 },
      intergroup: { kind: 'SHARED_PIPES', homes: 4, heatedLengthM: 20, unheatedLengthM: 60, pumpPowerW: 90, bufferThermalCoefficient: 1, pumpControl: 'VARIABLE_CONSTANT_PRESSURE' } })
    expect(hydraulic).not.toHaveProperty('network')
    expect(generationControl).toEqual({ kind: 'NETWORK_FOLLOWING', distributionMaximumC: 32.5, generatorMaximumC: 32.5 })
  })

  it('are the same floors when each flat has its own record', async () => {
    const equal = heatingOf(heatedFloors(4, { parts: [0.25, 0.25, 0.25, 0.25] })), { homeFlows, ...hydraulic } = equal.hydraulic
    expect({ ...equal, hydraulic }).toEqual(heatingOf(heatedFloors(4)))
    expect(homeFlows ?? [1, 1, 1, 1]).toEqual([1, 1, 1, 1])
    // Flats of unequal size with the same flow: the need of each, as a ratio to the mean.
    const unequal = heatedFloors(4, { parts: [0.2, 0.2, 0.3, 0.3], circuit: { Pcirculateur_Ch: 30 } })
    expect(heatingOf(unequal).hydraulic.homeFlows).toEqual([0.8, 0.8, 1.2, 1.2].map(value => expect.closeTo(value, 9)))
    await run(read(unequal))
  }, 60000)

  it('cost more electricity with the pipes than without', async () => {
    const [with_, without] = [await run(read(heatedFloors(4))), await run(read(heatedFloors(4, { pipes: { Type_Prim: 0 } })))]
    expect(with_.cep.value).toBeGreaterThan(without.cep.value)
  }, 60000)

  it('are a machine of each flat when there are as many and nothing between them', () => {
    const own = heatingOf(heatedFloors(4, { machine: { Rdim: 4 }, pipes: { Type_Prim: 0 } }))
    expect(own).not.toHaveProperty('homes')
    expect(own.generator.identicalMachines).toBe(1)
    expect(own.hydraulic.intergroup).toMatchObject({ kind: 'NO_PHYSICAL_BRANCH' })
  })
})

it('reads radiators on such machines too', async () => {
  const xml = replaced(replaced(heatedFloors(4, { machine: { Typo_Emetteur_Ch: 2 } }), '<Typologie_Emetteur_Chaud>3<', '<Typologie_Emetteur_Chaud>2<'), '<Classe_Variation_Spatiale_Chaud>1<', '<Classe_Variation_Spatiale_Chaud>5<')
  const { emitter, hydraulic } = heatingOf(xml)
  expect(emitter).toMatchObject({ kind: 'SINGLE_HYDRONIC_RADIATOR', spatialClass: 'C' })
  expect(hydraulic.network).toMatchObject({ heatedLengthM: 40 })
  await run(read(xml))
}, 60000)

describe('electric towel rails beside the floors', () => {
  it('have their part of the floor area and the power of one flat', async () => {
    const found = read(heatedFloors(4, { parts: [0.95], rails: 0.05 })), { electricEmitter } = component(found.declaration, 'heating').installation
    expect(codes(found.mapped)).toContain('ELECTRIC_EMITTER')
    expect(electricEmitter).toMatchObject({ convectiveShare: 0.2, spatialClass: 'B3', servedAreaRatio: expect.closeTo(0.05, 12), generator: { nominalPower: 500 } })
    const { hours } = await run(found), sum = of => hours.energy.reduce((total, hour) => total + of(hour), 0)
    expect(sum(hour => hour.electricEmitter.freshWh) / sum(hour => hour.heatingNeed.usefulRoomWh)).toBeCloseTo(0.05, 9)
  }, 60000)
})

describe('one plant for two zones', () => {
  const both = floorsInTwoZones(heatedFloors(2, { parts: [0.95], rails: 0.05 }), heatedFloors(3, { parts: [0.95], rails: 0.05, crossed: false }))
  it('serves all flats of both', async () => {
    const { zones } = importRseeZones(both)
    expect(zones.map(zone => codes(zone.blockers))).toEqual([[], []])
    const own = zones.map(zone => component(zone.declaration, 'heating').installation)
    for (const { homes, hydraulic, generator } of own) {
      expect([homes, hydraulic.intergroup.homes, generator.identicalMachines]).toEqual([5, 5, 2])
    }
    const climate = teachingClimate(siteOf(zones[0].declaration)), report = await simulateZones(zones.map(zone => compileDeclaration(zone.declaration, climate)), all)
    expect(report.cep).toMatchObject({ status: 'computed' })
    const water = report.zones.map(zone => zone.hours.energy.map(hour => hour.airWater.operatingWaterC))
    expect(Math.max(...water[0].map((value, i) => Math.abs(value - water[1][i])))).toBeLessThan(1e-9)
  }, 120000)
})

describe('what is refused', () => {
  it.each([
    ['a class of emitters for air', { machine: { Typo_Emetteur_Ch: 4 } }, 'EMITTER_CLASS'],
    ['a machine without performance', { machine: { COP: '' } }, 'HEAT_PUMP_VALUES'],
    ['pipes without a length', { pipes: { Lhvc_Prim: '' } }, 'HEATING_CIRCUIT'],
    ['three records for four flats', { parts: [0.3, 0.3, 0.4] }, 'HEATING_EMITTERS'],
    ['another class in space than that of floors', { change: text => replaced(text, '<Classe_Variation_Spatiale_Chaud>1<', '<Classe_Variation_Spatiale_Chaud>4<') }, 'HEATING_EMITTERS'],
    ['a floor that loses heat through its back', { change: text => replaced(text, '<Per_dos>0<', '<Per_dos>1<') }, 'HEATING_EMITTERS']
  ])('%s', (_, options, code) => { expect(blockersOf(heatedFloors(4, options))).toContain(code) })
  it('a machine with ducts or on another source', () => {
    for (const source of [{ Pvent_Gaine: 80 }, { Id_Fl_Amont: 1 }]) expect(blockersOf(heatedFloors(4, { source })).length).toBeGreaterThan(0)
  })
})
