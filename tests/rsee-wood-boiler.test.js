// AMB-281: the wood boilers of a study file, with their tank, shared pipes and loop. The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeZones, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { codes, component, onOneBoiler, onWood } from './rsee-homes.js'

const imported = given => { const found = importRseeEnergy(onWood(4, given)); expect(codes(found.blockers)).toEqual([]); return found }
const blockersOf = given => codes(importRseeEnergy(onWood(4, given)).blockers)

describe('the wood boilers of a building', () => {
  it('are read with their tank, pipes and loop', () => {
    const { declaration, mapped, approximated } = imported(), { kind, installation, hotWater } = component(declaration, 'boiler')
    expect(codes(mapped)).toEqual(expect.arrayContaining(['SHARED_WOOD_BOILER', 'SHARED_HEATING_PIPES', 'HOT_WATER_LOOP', 'TANK', 'RADIATORS']))
    expect(codes(mapped)).not.toContain('SHARED_GAS_BOILER')
    expect(codes(approximated)).toContain('WOOD_BOILER_READING')
    expect(kind).toBe('WOOD_BOILER')
    // Two in each of the two assemblies. 91.8 / 1.08 = 85 and 90.72 / 1.08 = 84.
    expect(installation).toMatchObject({ homes: 4, tank: { count: 2, volume: 300 }, generator: { kind, count: 4, nominalPower: 30000, intermediatePower: 9000, loading: 'AUTOMATIC_FAN', location: 'UNHEATED', standbyLoss: { status: 'MEASURED', value: 200 } } })
    expect(installation.generator.nominalEfficiency.valuePercentPCS).toBeCloseTo(85, 10)
    expect(installation.generator.intermediateEfficiency.valuePercentPCS).toBeCloseTo(84, 10)
    expect(hotWater.declaration.primaryNetwork).toMatchObject({ kind: 'LOOP', homes: 4 })
    expect(declaration.actualEquipment).toMatchObject({ heating: 'WOOD_BOILER', domesticHotWater: 'WOOD_BOILER_STORAGE' })
  })

  it('say so when the file marks the loss at rest as a default, and ignore a value beside that mark', () => {
    const given = { boiler: { Valeur_Mesuree_Defaut_Q_po_30: 0 } }, { declaration, approximated } = imported(given)
    expect(codes(approximated)).toContain('WOOD_BOILER_DEFAULT_LOSS')
    expect(component(declaration, 'boiler').installation.generator.standbyLoss).toMatchObject({ status: 'SOURCE_DEFAULT' })
    expect(component(declaration, 'boiler').installation.generator.standbyLoss).not.toHaveProperty('value')
    expect(codes(imported().approximated)).not.toContain('WOOD_BOILER_DEFAULT_LOSS')
    for (const zone of importRseeZones(onOneBoiler(onWood(2, given), onWood(3, { ...given, crossed: false }))).zones) {
      expect(codes(zone.blockers)).toEqual([])
      expect(codes(zone.approximated)).toContain('WOOD_BOILER_DEFAULT_LOSS')
    }
  })

  it('burn pellets with fuel code 1, and may then have default efficiencies', async () => {
    const byDefault = { Valeur_Certifiee_Defaut_R_pn: 0, Valeur_Certifiee_Defaut_R_Pint: 0 }, { declaration } = imported({ boiler: byDefault })
    expect(component(declaration, 'boiler').installation.generator).toMatchObject({ fuel: 'PELLETS', nominalEfficiency: { status: 'SOURCE_DEFAULT' } })
    expect((await simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['cep'] })).cep.status).toBe('computed')
    for (const TypeCombustibleBois of [0, 2, 3]) {
      expect(component(imported({ boiler: { TypeCombustibleBois } }).declaration, 'boiler').installation.generator).not.toHaveProperty('fuel')
      expect(blockersOf({ boiler: { ...byDefault, TypeCombustibleBois } })).toEqual(['SHARED_BOILER_VALUES'])
    }
  }, 60000)

  it('give a Cep, and a Cep,nr without the wood', async () => {
    const { declaration } = imported(), report = await simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh', 'cep', 'cepNr'], hours: 'all' })
    expect([report.dh.status, report.cep.status, report.cepNr.status]).toEqual(['computed', 'computed', 'computed'])
    const wood = report.hours.energy.reduce((sum, { woodWh }) => sum + woodWh.heating + woodWh.ecs, 0)
    expect(report.cep.value - report.cepNr.value).toBeCloseTo(wood / 1000 / report.cep.detail.referenceSurface.value, 6)
  }, 60000)

  it('are refused with an unknown way of loading or another place', () => {
    for (const boiler of [{ Alim_Chaudiere_Bois: 4 }]) expect(blockersOf({ boiler }), JSON.stringify(boiler)).toEqual(['SHARED_BOILER_VALUES'])
    // No class of a wood boiler, another energy, and among the heated rooms.
    for (const given of [{ boiler: { Class_Chaud_Bois: 0 } }, { boiler: { Id_Fou_Gen_1: 1 } }, { generation: { Pos_Gen: 1 } }]) expect(blockersOf(given), JSON.stringify(given)).toContain('HEATING_SYSTEM')
  })

  it('may serve two zones', async () => {
    const { zones } = importRseeZones(onOneBoiler(onWood(2), onWood(3, { crossed: false })))
    for (const { blockers } of zones) expect(codes(blockers)).toEqual([])
    const climate = teachingClimate(siteOf(zones[0].declaration)), report = await simulateZones(zones.map(zone => compileDeclaration(zone.declaration, climate)), { indicators: ['cep', 'finalEnergy'] })
    expect(report.cep.status).toBe('computed')
  }, 120000)
})
