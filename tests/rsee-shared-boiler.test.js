// AMB-223: the gas boilers of a whole building in a study file, with their tank, shared pipes and loop. The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeZones, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { resolveDhSingleHydronicRadiatorEmitter } from '../dist/method/core/thermal-model/dh-heating-emission.js'
import { codes, component, onOneBoiler, replaced, sharedGas } from './rsee-homes.js'

const imported = (...given) => { const found = importRseeEnergy(sharedGas(...given)); expect(codes(found.blockers)).toEqual([]); return found }
const blockersOf = given => codes(importRseeEnergy(typeof given === 'string' ? given : sharedGas(4, given)).blockers)
const near = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(1e-6 * Math.max(1, Math.abs(wanted)))

describe('the gas boilers of a building', () => {
  it('are read with their tanks, pipes and loop as they stand', () => {
    // Two tanks, each with its two boilers (Eq. 1960).
    const { declaration, mapped, approximated } = imported()
    expect(codes(mapped)).toEqual(expect.arrayContaining(['SHARED_GAS_BOILER', 'SHARED_HEATING_PIPES', 'HOT_WATER_LOOP', 'TANK', 'RADIATORS']))
    expect(mapped.find(note => note.code === 'SHARED_GAS_BOILER').count).toBe(4)
    expect(codes(approximated)).toContain('SHARED_BOILER_READING')
    for (const code of ['OUTDOOR_PLANT', 'HOT_WATER_REPRESENTED']) expect(codes(approximated)).not.toContain(code)
    const { installation, hotWater } = component(declaration, 'boiler')
    // 93.24 / 1.11 = 84 and 107.67 / 1.11 = 97 (Tableau 116).
    expect(installation).toMatchObject({ homes: 4, unheatedBufferFactor: 0.8,
      generator: { kind: 'NATURAL_GAS_CONDENSING_BOILER', technology: 'CONDENSING', count: 4, location: 'UNHEATED', nominalPower: 30000, intermediatePower: 9000,
        nominalEfficiency: { valuePercentPCS: expect.closeTo(84, 10) }, intermediateEfficiency: { valuePercentPCS: expect.closeTo(97, 10) } },
      tank: { count: 2, volume: 300, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 1.8, maximumTemperature: 368.15, controller: { baseSensorZone: 3, programming: 'PERMANENT' } },
      hydraulic: { nominalFlowM3PerHour: 0.3, intergroup: { kind: 'SHARED_PIPES', homes: 4, heatedLengthM: 80, heatedLinearUWattsPerMK: 0.2, unheatedLengthM: 10, unheatedLinearUWattsPerMK: 0.25,
        bufferThermalCoefficient: 0.8, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 60 } } })
    expect(installation).not.toHaveProperty('ecsOperatingWaterC')
    expect(hotWater.declaration).toMatchObject({ heatedPipeLength: 8, primaryNetwork: { kind: 'LOOP', homes: 4, heatedLength: 60, outsideLength: 10, bufferThermalCoefficient: 0.8, pumpPowerW: 40 } })
    expect(declaration.actualEquipment).toMatchObject({ heating: 'GAS_CONDENSING', domesticHotWater: 'GAS_BOILER_STORAGE' })
  })

  it('give a Cep, and the DH that the study for summer has', async () => {
    const { declaration, summer } = imported(), climate = teachingClimate(siteOf(declaration))
    const year = await simulate(compileDeclaration(declaration, climate), { indicators: ['dh', 'finalEnergy', 'cep'] })
    expect([year.dh.status, year.cep.status]).toEqual(['computed', 'computed'])
    // The boilers and tanks stand outside, so what heats the water does not count.
    near(year.dh.value, (await simulate(compileDeclaration(summer.declaration, climate), { indicators: ['dh'] })).dh.value, 'DH')
  }, 60000)

  it('may be a single one', () => {
    const { declaration } = imported(4, { boiler: { Rdim: 1 }, tank: { nb_assembl: 1 } })
    expect(component(declaration, 'boiler').installation.generator).toMatchObject({ kind: 'NATURAL_GAS_CONDENSING_BOILER', technology: 'CONDENSING', count: 1 })
    expect(declaration.actualEquipment.heating).toBe('GAS_CONDENSING')
  })

  it('stand outdoors when the file names no space around them', () => {
    const { declaration, approximated } = imported(4, { space: 0 }), { installation, hotWater } = component(declaration, 'boiler')
    expect(codes(approximated)).toContain('OUTDOOR_PLANT')
    expect([installation.unheatedBufferFactor, installation.hydraulic.intergroup.bufferThermalCoefficient, hotWater.declaration.primaryNetwork.bufferThermalCoefficient]).toEqual([1, 1, 1])
  })

  it('have pipes of the radiators outdoors when the file names no space around these (AMB-330)', async () => {
    const circuit = { Lhvc: 20, Umoyen_Hvc_Ch: 0.3 }, outside = imported(4, { space: 0, circuit }), inside = imported(4, { space: 0 }), { installation } = component(outside.declaration, 'boiler')
    expect(codes(outside.approximated)).toContain('OUTDOOR_PLANT')
    // 20 m for four flats.
    expect(installation).toMatchObject({ unheatedBufferFactor: 1, hydraulic: { network: { unheatedLengthM: 5, unheatedLinearUWattsPerMK: 0.3 } } })
    const climate = teachingClimate(siteOf(outside.declaration)), cep = async ({ declaration }) => (await simulate(compileDeclaration(declaration, climate), { indicators: ['cep'] })).cep.value
    expect(await cep(outside)).toBeGreaterThan(await cep(inside))
    // A space that the building does not have.
    expect(blockersOf({ space: 0, circuit: { ...circuit, Id_Et: 99 } })).toEqual(['HEATING_CIRCUIT'])
  }, 60000)

  it('have radiators with the class of blown air as the file enters it, and say so (AMB-331)', async () => {
    const withClass = number => replaced(sharedGas(4), '<Classe_Variation_Spatiale_Chaud>4<', `<Classe_Variation_Spatiale_Chaud>${number}<`)
    const { declaration, blockers, approximated } = importRseeEnergy(withClass(3)), { emitter } = component(declaration, 'boiler').installation
    expect(codes(blockers)).toEqual([])
    expect(codes(approximated)).toContain('RADIATOR_CLASS')
    expect(codes(imported(4).approximated)).not.toContain('RADIATOR_CLASS')
    expect(emitter).toMatchObject({ kind: 'SINGLE_HYDRONIC_RADIATOR', spatialClass: 'B2', classOfOtherEmitters: true })
    // Tableau 82 below 4 m: 0 K for B2, 0.2 K for B3. Tableau 85: 0.70 by convection for both.
    const read = given => resolveDhSingleHydronicRadiatorEmitter({ ...emitter, ...given }), radiant = { spatialClass: 'B3', classOfOtherEmitters: undefined }
    expect([read({}), read(radiant)].map(({ spatialVariation, convectiveFraction }) => [spatialVariation, convectiveFraction])).toEqual([[0, 0.7], [0.2, 0.7]])
    expect(() => read({ classOfOtherEmitters: undefined })).toThrow(/classOfOtherEmitters/)
    expect(() => read({ spatialClass: 'B3' })).toThrow(/classOfOtherEmitters/)
    const { cep } = await simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['cep'] })
    expect(cep.status).toBe('computed')
    // A heated floor.
    expect(blockersOf(withClass(1))).toEqual(['HEATING_EMITTERS'])
  }, 60000)

  it('may have no pipes of their own', () => {
    const { declaration, mapped } = imported(4, { pipes: { Type_Prim: 0 } })
    expect(codes(mapped)).not.toContain('SHARED_HEATING_PIPES')
    expect(component(declaration, 'boiler').installation.hydraulic.intergroup.kind).toBe('NO_PHYSICAL_BRANCH')
  })

  it('are refused when they are another plant', () => {
    // A pellet boiler, which can have a gas code of 0 beside its own code, a boiler that does not condense, another gas, hot water alone, cogeneration, an electric element in the tank, and boilers among the heated rooms.
    for (const given of [{ boiler: { Generateur: 6, R_Pint: 95 } }, { boiler: { Generateur: 6 } }, { boiler: { R_Pint: 95 } }, { boiler: { Combustible_Gaz: 1 } }, { boiler: { Id_Fou_Gen_1: 3 } }, { boiler: { Is_Cogeneration: 1 } }, { tank: { Type_prod_stockage: 1 } }, { generation: { Pos_Gen: 1 } }]) {
      expect(blockersOf(given), JSON.stringify(given)).toContain('HEATING_SYSTEM')
    }
  })
  it('are refused when a value is missing', () => {
    for (const given of [{ boiler: { Pn_gen: 0 } }, { generation: { Id_Et: 99 } }, { pipes: { Umoyen_Vc_Prim_Ch: '' } }, { pipes: { Gest_Circ_Prim_Ch: 7 } }, { pipes: { Id_Et: 99 } }, { loop: { Id_Et: 99 } }]) {
      expect(blockersOf(given), JSON.stringify(given)).toEqual(['SHARED_BOILER_VALUES'])
    }
    expect(blockersOf({ tank: { Theta_Cons: 60 } })).toEqual(['TANK_CONTROL'])
    // Pipes of the flats and the boilers in two different spaces.
    expect(blockersOf({ generation: { Id_Et: 0 }, circuit: { Lhvc: 5, Id_Et: 7 } })).toEqual(['EQUIPMENT_VALUES'])
  })
  it('are refused when they serve another building too', () => {
    const xml = replaced(sharedGas(), /<Batiment>.*?<\/Batiment>/s, text => text + replaced(text, '<Index>1<', '<Index>2<'))
    const { blockers } = importRseeEnergy(xml, { building: 0 })
    expect(codes(blockers)).toEqual(['SHARED_BOILER_VALUES'])
  })
})

describe('the gas boilers of two zones', () => {
  it('are one plant for all flats', async () => {
    const { zones } = importRseeZones(onOneBoiler(sharedGas(2), sharedGas(3, { crossed: false })))
    for (const { blockers } of zones) expect(codes(blockers)).toEqual([])
    const boilers = zones.map(zone => component(zone.declaration, 'boiler'))
    expect(boilers[0].installation.generator.generationId).toBe(boilers[1].installation.generator.generationId)
    for (const { installation, hotWater } of boilers) {
      expect(installation).toMatchObject({ homes: 5, tank: { count: 2 }, hydraulic: { nominalFlowM3PerHour: 0.3, intergroup: { homes: 5, heatedLengthM: 80, pumpPowerW: 60 } } })
      expect(hotWater.declaration.primaryNetwork).toMatchObject({ homes: 5, heatedLength: 60, outsideLength: 10, pumpPowerW: 40 })
    }
    const climate = teachingClimate(siteOf(zones[0].declaration)), report = await simulateZones(zones.map(zone => compileDeclaration(zone.declaration, climate)), { indicators: ['cep', 'finalEnergy'] })
    expect(report.cep.status).toBe('computed')
  }, 120000)
})
