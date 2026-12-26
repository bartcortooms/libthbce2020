import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeSummer, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { programmingAllows } from '../dist/method/core/thermal-model/dh-indirect-hp-storage.js'
import { syntheticRsee } from './rsee-fixture.js'

const xml = syntheticRsee({ buildings: [{ exact: true, energy: true }] })
const codes = notes => notes.map(note => note.code)
const pumpOf = study => study.installation.components.find(item => item.id === 'heat-pump')
const changed = (from, to) => {
  expect(xml).toContain(from)
  return importRseeEnergy(xml.replace(from, to))
}
const blockedBy = (from, to) => {
  const result = changed(from, to)
  expect(result.declaration).toBeUndefined()
  return codes(result.blockers)
}
const run = (study, indicators) => simulate(compileDeclaration(study, teachingClimate(siteOf(study))), { indicators })

describe('reading the installation of a study file', () => {
  const { declaration, blockers, approximated, mapped } = importRseeEnergy(xml)

  it('carries the heat pump, its circuit, the electric emitter and the tank as written', () => {
    expect(blockers).toEqual([])
    expect(codes(mapped)).toEqual(expect.arrayContaining(['HEAT_PUMP', 'RADIATORS', 'ELECTRIC_EMITTER', 'HEATING_BACKUP', 'TANK', 'VENTILATION']))
    expect(codes(approximated)).toEqual(['PEAK_DURATION', 'LEAKAGE_CLASS', 'SHUTTER_SOLAR_FACTORS', 'WATER_LAW', 'AUXILIARY_STATUS', 'CHARGE_EXCHANGER'])
    const { system, emitter, hydraulic, generationControl } = pumpOf(declaration)
    // Rows are water temperatures and columns outdoor ones. Powers are in kW in the file.
    expect(system.heatPump.heating.performance).toMatchObject({ meanWaterTemperaturesC: [32.5, 42.5], airTemperaturesC: [-7, 7], cop: [[2.8, 4], [2.2, 3.2]],
      absorbedPowerW: [[2000, 1500], [2400, 1800]], performanceStatus: [['CERTIFIED', 'CERTIFIED'], ['CERTIFIED', 'JUSTIFIED']], nominalHeatingPowerAt7W: 6000 })
    expect(system.heatPump.heating).toMatchObject({ idleRatio: { status: 'CERTIFIED', ratio: 0.015 }, compressor: { kind: 'VARIABLE', continuous: { status: 'SOURCE_DEFAULT' } } })
    expect(system.heatPump.ecs.performance).toEqual({ kind: 'MEASURED_PIVOT', status: 'CERTIFIED', copPivot: 2.7, absorbedPowerPivotW: 1200 })
    expect(system.heatingBackup).toMatchObject({ nominalPowerW: 3000, heatingPriority: { heatPump: 1, backup: 2 } })
    expect(system.storage).toMatchObject({ volume: 200, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 3, controller: { programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 3 } },
      backup: { nominalPowerW: 1500, zone: 3, sensorZone: 4, programming: 'NIGHT_ONLY', hysteresis: { status: 'SOURCE_DEFAULT_2K' } } })
    expect(system.emitter.applianceClass).toBe('SHOWERS_ONLY')
    expect(emitter).toMatchObject({ radiators: { spatialClass: 'C' }, electric: { spatialClass: 'B3', servedAreaRatio: 0.1, generator: { nominalPower: 1000 } } })
    expect(hydraulic).toMatchObject({ flowControl: 'VARIABLE', pumpControl: 'VARIABLE_REDUCED_PRESSURE', network: { heatedLengthM: 40, heatedLinearUWattsPerMK: 0.3 } })
    // 45 °C out and 40 °C back.
    expect(generationControl.distributionMaximumC).toBe(42.5)
    expect(JSON.stringify(declaration)).not.toContain('MARKER')
  })

  it('gives no study when the file holds something which is not carried', () => {
    expect(blockedBy('<Date_depot_PC>2025-02-01<', '<Date_depot_PC><')).toEqual(['PERMIT_DATE'])
    expect(blockedBy('<Date_depot_PC>2025-02-01<', '<Date_depot_PC>2026-06-01<')).toEqual(['LATER_ENVELOPE'])
    expect(blockedBy('<detection_presence>0<', '<detection_presence>1<')).toEqual(['HEATING_EMITTERS'])
    expect(blockedBy('<Rat_s_ch>0.1<', '<Rat_s_ch>0.2<')).toEqual(['HEATING_EMITTERS'])
    expect(blockedBy('<Lvc_Prim>0<', '<Lvc_Prim>5<')).toEqual(['HEATING_SYSTEM'])
    expect(blockedBy('<Source_Amont_Air>1<', '<Source_Amont_Air>2<')).toEqual(['HEATING_SYSTEM'])
    expect(blockedBy('<Qnom_Ch>0.5<', '<Qnom_Ch>0<')).toEqual(['HEATING_CIRCUIT'])
    expect(blockedBy('<Type_Gestion_Chaud_Gen>2<', '<Type_Gestion_Chaud_Gen>1<')).toEqual(['HEATING_PROGRAMME'])
    expect(blockedBy('<Theta_Amont_Air_Eau_Ch>2<', '<Theta_Amont_Air_Eau_Ch>3<')).toEqual(['HEAT_PUMP_VALUES'])
    expect(blockedBy('<Statut_Taux_Ch>0<', '<Statut_Taux_Ch>2<')).toEqual(['HEAT_PUMP_VALUES'])
    expect(blockedBy('<Theta_Cons>55<', '<Theta_Cons>60<')).toEqual(['TANK_CONTROL'])
    expect(blockedBy('</Entree_Projet>', '<Parking_Collection><Parking><Index>1</Index></Parking></Parking_Collection></Entree_Projet>')).toEqual(['CAR_PARK_VALUES'])
    expect(blockedBy('</Batiment>', '<Ascenseur_Collection><Ascenseur><Index>1</Index></Ascenseur></Ascenseur_Collection></Batiment>')).toEqual(['SHARED_SERVICES'])
    expect(blockedBy('</Batiment>', '<PV_install_Collection><PV><Index>1</Index></PV></PV_install_Collection></Batiment>')).toEqual(['ELECTRICITY_PRODUCTION'])
  })

  it('names what stands in the way of DH as well', () => {
    expect(blockedBy('<Is_Climatise>0<', '<Is_Climatise>1<')).toEqual(['AIR_CONDITIONED'])
    const other = importRseeEnergy(syntheticRsee({ buildings: [{ exact: true, summer: true }] }))
    expect(other.declaration).toBeUndefined()
    expect(codes(other.blockers)).toEqual(['PERMIT_DATE', 'HEATING_EMITTERS'])
  })

  it('takes a permit date from the caller only when the file holds none', () => {
    const date = value => importRseeEnergy(value, { permitDepositDate: '2024-03-01' }).declaration.permitDepositDate
    expect(date(xml.replace('<Date_depot_PC>2025-02-01</Date_depot_PC>', ''))).toBe('2024-03-01')
    expect(date(xml)).toBe('2025-02-01')
  })

  it('accepts an electric generation attached to another building, and says so', () => {
    const [own, other] = xml.split('<Generation><Index>12</Index><Id_Bat>1</Id_Bat>')
    const shared = importRseeEnergy(own + '<Generation><Index>12</Index><Id_Bat>9</Id_Bat>' + other)
    expect(codes(shared.approximated)).toContain('SHARED_ELECTRIC_GENERATOR')
    expect(shared.declaration).toEqual(declaration)
  })

  it('calculates DH and Cep, and the DH of the study for summer comfort', async () => {
    const result = await run(declaration, ['dh', 'finalEnergy', 'cep', 'cepNr'])
    expect(result.dh.status).toBe('computed')
    expect(result.cep.status).toBe('computed')
    const { consumed, totalConsumed } = result.finalEnergy.detail.annual.electricity
    expect(consumed.heating).toBeGreaterThan(0)
    expect(consumed.ecs).toBeGreaterThan(0)
    // Electricity counts 2.3 times in Cep. The rest is the allowance for cooling.
    expect(result.cep.value).toBeGreaterThanOrEqual(2.3 * totalConsumed / 100 / 1000 - 1e-9)
    const summer = await run(importRseeSummer(xml).declaration, ['dh'])
    expect(Math.abs(result.dh.value - summer.dh.value)).toBeLessThanOrEqual(0.01 * summer.dh.value + 0.1)
  }, 60000)
})

it('lets a tank generator run at night or by day (Eqs. 1810 to 1812)', () => {
  const hours = programming => Array.from({ length: 24 }, (_, i) => i + 1).filter(hour => programmingAllows(programming, hour))
  expect(hours('PERMANENT')).toHaveLength(24)
  expect(hours('NIGHT_ONLY')).toEqual([1, 2, 3, 4, 24])
  expect(hours('DAY_ONLY')).toEqual([11, 12, 13, 14, 15, 16])
})
