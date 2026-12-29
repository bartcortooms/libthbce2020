// AMB-352: a study file with heat pumps that heat the floors of flats and cool them in summer. The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeZones, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { cooledFloors, cooledFloorsInTwoZones } from './rsee-heated-floors.js'
import { codes, component, replaced } from './rsee-homes.js'

const all = { indicators: ['dh', 'finalEnergy', 'cep'], hours: 'all' }
const read = xml => { const found = importRseeEnergy(xml); expect(codes(found.blockers)).toEqual([]); return found }
const heatingOf = xml => component(read(xml).declaration, 'heating')
const run = async ({ declaration }) => {
  const report = await simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), all)
  for (const key of ['dh', 'finalEnergy', 'cep']) expect(report[key], JSON.stringify(report[key]).slice(0, 400)).toMatchObject({ status: 'computed' })
  return report
}

describe('floors that the machines of a building cool', () => {
  it('keep the table, the circuit of a flat and the variation in time', () => {
    const found = read(cooledFloors(4)), { kind, coolingLink, installation: { homes, cooling } } = component(found.declaration, 'heating')
    expect([kind, homes, coolingLink.kind, found.declaration.building.zones[0].isCooled]).toEqual(['REVERSIBLE_AIR_WATER_HEAT_PUMP', 4, 'REVERSIBLE_AIR_WATER_HP_COOLING', true])
    expect(codes(found.mapped)).toEqual(expect.arrayContaining(['HEATED_FLOOR', 'COOLED_FLOOR']))
    // 3.1 · 2.2 kW at 35 °C and 9.5 °C.
    expect(cooling.machine).toMatchObject({ nominalCoolingPowerW: expect.closeTo(6820, 6), idleRatio: { ratio: 0.008 }, compressor: { emitterTypology: 3 }, limits: { selector: 'NONE' },
      performance: { outdoorAirTemperaturesC: [35], meanWaterTemperaturesC: [9.5, 20.5], eer: [[3.1], [4.5]], absorbedPowerW: [[2200], [1600]] } })
    // The file also has a departure of 70 °C, which a constant return leaves without effect.
    expect(cooling.circuit).toMatchObject({ temperatureControl: { kind: 'CONSTANT_RETURN', returnC: 23 }, nominalDifferenceK: -5, flowControl: 'VARIABLE', heatedLengthM: 40, heatedLinearUWattsPerMK: 0.24, nominalFlowM3PerHour: 0.8 })
    expect(cooling.emitter).toMatchObject({ kind: 'COOLED_FLOOR', temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' }, backLossFraction: 0 })
    expect(cooling).not.toHaveProperty('commonPipes')
  })

  it('give a Cep with electricity for cooling', async () => {
    const { hours, cep } = await run(read(cooledFloors(4))), sum = of => hours.energy.reduce((total, hour) => total + of(hour), 0)
    expect(sum(hour => hour.electricityWh.cooling)).toBeGreaterThan(0)
    expect(cep.value).toBeGreaterThan(0)
  }, 60000)

  it('may have common pipes, which cost electricity', async () => {
    const pipes = { Type_Prim: 1, Lvc_Prim: 20, Lhvc_Prim: 60, Umoyen_Vc_Prim_Fr: 0.25, Umoyen_Hvc_Prim_Fr: 0.2, Gest_Circ_Prim_Fr: 2, Pcirc_Prim_Fr: 90 }, xml = cooledFloors(4, { coldPipes: pipes })
    expect(heatingOf(xml).installation.cooling.commonPipes).toEqual({ pumpControl: 'VARIABLE_CONSTANT_PRESSURE', pumpPowerW: 90, bufferFactor: 1, heatedLengthM: 20, heatedLinearUWattsPerMK: 0.25, unheatedLengthM: 60, unheatedLinearUWattsPerMK: 0.2 })
    expect((await run(read(xml))).cep.value).toBeGreaterThan((await run(read(cooledFloors(4)))).cep.value)
  }, 90000)

  it('give all the cold when they serve a part of the floor area', () => {
    const found = read(cooledFloors(4, { parts: [0.23, 0.23, 0.23, 0.23], rails: 0.08 }))
    expect(codes(found.approximated)).toContain('PART_COOLED')
    expect(codes(read(cooledFloors(4)).approximated)).not.toContain('PART_COOLED')
  })
})

describe('one plant that heats and cools two zones', () => {
  it('gives each its part of one demand', async () => {
    const { zones } = importRseeZones(cooledFloorsInTwoZones(cooledFloors(2, { parts: [0.95], rails: 0.05 }), cooledFloors(3, { parts: [0.95], rails: 0.05, crossed: false })))
    expect(zones.map(zone => codes(zone.blockers))).toEqual([[], []])
    expect(zones.map(zone => component(zone.declaration, 'heating').installation.homes)).toEqual([5, 5])
    const climate = teachingClimate(siteOf(zones[0].declaration)), report = await simulateZones(zones.map(zone => compileDeclaration(zone.declaration, climate)), all)
    expect(report.cep).toMatchObject({ status: 'computed' })
    const [first, second] = report.zones.map(zone => zone.hours.energy), given = hour => hour.services.cooling.suppliedWh
    // The machine sees one demand at one temperature, and all that it gives goes to the five homes.
    expect(first.every((hour, i) => hour.coolingWater.machineWaterC === second[i].coolingWater.machineWaterC)).toBe(true)
    const whole = first.reduce((sum, hour, i) => sum + Math.max(0, 2 * given(hour) + 3 * given(second[i]) - hour.coolingWater.plantRequestWh), 0)
    expect(whole).toBeLessThan(1e-3)
    expect(first.some(hour => given(hour) > 0) && second.some(hour => given(hour) > 0)).toBe(true)
  }, 120000)
})

describe('what is refused', () => {
  it.each([
    ['another class in space than that of a cooled floor', { change: text => text.replaceAll('<Classe_Variation_Spatiale_Froid>1<', '<Classe_Variation_Spatiale_Froid>2<') }, 'AIR_CONDITIONED'],
    ['a table without its pivot', { machine: { EER: '' } }, 'HEAT_PUMP_VALUES'],
    ['cold from another source', { machine: { Id_Source_Amont_Fr: 2 } }, 'HEAT_PUMP_VALUES'],
    ['a constant temperature of the machine', { generation: { Type_Gestion_Froid_Gen: 1 } }, 'HEATING_PROGRAMME'],
    ['another water law', { cold: { Gest_2nd_Fr: 3 } }, 'HEATING_CIRCUIT'],
    ['pipes that belong to another generation', { coldPipes: { Id_Gen: 42 } }, 'HEATING_CIRCUIT'],
    ['unequal homes with a pump of variable speed', { parts: [0.2, 0.2, 0.3, 0.3], cold: { Pcirculateur_Fr: 30 } }, 'HEATING_CIRCUIT']
  ])('%s', (_, options, code) => { expect(codes(importRseeEnergy(cooledFloors(4, options)).blockers)).toContain(code) })
  it('floors that cool in a building without air conditioning', () => {
    expect(codes(importRseeEnergy(replaced(cooledFloors(4), '<Is_Climatise>1<', '<Is_Climatise>0<')).blockers)).toContain('HEATING_EMITTERS')
  })
  it('floors that cool in some flats only', () => {
    const xml = cooledFloors(4, { change: text => text.replace('<Is_emetteur_froid>1<', '<Is_emetteur_froid>0<') })
    expect(codes(importRseeEnergy(xml).blockers).length).toBeGreaterThan(0)
  })
})
