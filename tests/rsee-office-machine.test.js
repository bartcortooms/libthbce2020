// AMB-415 to AMB-419: a study file of offices with one machine for heating, cooling and hot water. The offices and the machine are invented.
import { describe, expect, it } from 'vitest'
import { compileBioclimatic, importRseeOffice, simulate, siteOf, teachingClimate } from '../dist/index.js'
import { floorOffice } from './rsee-office-file.js'

const read = (...pairs) => importRseeOffice(floorOffice(...pairs)), codes = notes => notes.map(note => note.code)
const yearOf = async declaration => (await simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh', 'finalEnergy', 'cep'] }))

describe('one machine for heating, cooling and hot water in the file of an office', () => {
  it('has the machine, the floor and the tank with its element', () => {
    const { declaration, mapped, approximated, withoutCep, blockers } = read(), { heating, heatingEmitter, hotWater } = declaration.officeEquipment
    expect([blockers, withoutCep]).toEqual([[], []])
    expect(codes(mapped)).toContain('OFFICE_MACHINE')
    expect(codes(mapped)).not.toContain('OFFICE_HOT_WATER')
    for (const code of ['HEATING_REPRESENTED', 'HOT_WATER_NOT_COUNTED', 'WINTER_AIR_TREATMENT', 'OFFICE_COOLING_CELLS']) expect(codes(approximated)).not.toContain(code)
    // The file writes another share of convection (Pem_conv_ch). That of a floor is the one of Tableau 85.
    expect(heatingEmitter).toEqual({ kind: 'HEATED_FLOOR', ceilingBand: 'BELOW_4', temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' }, backLossFraction: 0.04 })
    expect(heating).toMatchObject({ kind: 'AIR_TO_WATER', restart: 'CLOCK_WITH_ROOM_CONTROL', location: 'UNHEATED',
      machine: { idleRatio: { status: 'CERTIFIED', ratio: 0.01 }, limits: { selector: 'NONE' }, compressor: { kind: 'VARIABLE', emitterTypology: 3 }, performance: { cop: [[4.5]], absorbedPowerW: [[2000]], nominalHeatingPowerAt7W: 9000 },
        hotWater: { limits: { selector: 'NONE' }, performance: { copPivot: 3.5, absorbedPowerPivotW: 1000 } } },
      floor: { flowControl: 'VARIABLE', temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 38 }, designDropK: 6, nominalFlowM3PerHour: 1.5, residualFlowM3PerHour: 0.1, pumpPowerW: 25, pipes: { heatedLengthM: 12, heatedLinearUWattsPerMK: 0.25 } },
      cooling: { restart: 'CLOCK_WITH_ROOM_CONTROL', temporalControl: { status: 'CERTIFIED', variationK: -0.6 }, circuit: { flowControl: 'CONSTANT_CONTINUOUS', temperatureControl: { kind: 'CONSTANT_DEPARTURE', departureC: 18 }, nominalDifferenceK: -5, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 22 },
        machine: { nominalCoolingPowerW: 9000, performance: { eer: [[3], [4.2]], absorbedPowerW: [[3000], [2500]], outdoorAirTemperaturesC: [35], meanWaterTemperaturesC: [9.5, 20.5] } } } })
    expect(hotWater).toEqual({ kind: 'TANK_OF_THE_MACHINE', volumeL: 150, loss: { status: 'CERTIFIED', wattsPerKelvin: 1.2 }, maximumTemperatureC: 85, exchangerHeight: 0.2, controller: { sensorZone: 1, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' } },
      element: { nominalPowerW: 2000, zone: 3, sensorZone: 4, relativeHeight: 0.6, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' }, heatedFraction: 0.4 },
      needAreaM2: 90, taps: { applianceClass: 'SHOWERS_ONLY', mixingShares: { ordinary: 0, economic: 1, timed: 0 } }, pipes: { lengthM: 'DEFAULT', internalDiameterM: 0.012, temperatureC: 53 } })
  })
  it('has the default share of the tank when the file marks it as a default (AMB-496)', () => {
    expect(read(['<Statut_faux>1<', '<Statut_faux>0<']).declaration.officeEquipment.hotWater.element.heatedFraction).toBe(0.5)
  })
  it('has one share of power at rest for all its modes, unless it is a default (AMB-560)', () => {
    const shareIn = (...pairs) => read(...pairs).declaration.officeEquipment.heating.cooling.machine.idleRatio
    expect([shareIn(), shareIn(['<Statut_Taux_Ch>0<', '<Statut_Taux_Ch>3<'])]).toEqual([{ status: 'THAT_OF_THE_MACHINE' }, undefined])
  })
  it('has a Cep with cooling that is calculated, and no lump sum', async () => {
    const { office, dh } = await yearOf(read().declaration), { finalKWhPerM2: used, coolingLumpSum } = office.cep.detail
    expect([dh.status, office.cep.status]).toEqual(['computed', 'computed'])
    for (const use of ['heating', 'cooling', 'hotWater', 'pumps']) expect(used[use], use).toBeGreaterThan(0)
    expect(coolingLumpSum.finalKWhPerM2).toBe(0)
    expect(office.cep.value).toBeCloseTo(2.3 * Object.values(used).reduce((sum, value) => sum + value, 0), 6)
  }, 90_000)
  it('goes on when a restart asks a constant flow for more than it can carry (AMB-419)', async () => {
    const { declaration } = read(['<Mode_Reg_Debit_Ch>3<', '<Mode_Reg_Debit_Ch>1<'], ['<Gest_2nd_Ch>1<', '<Gest_2nd_Ch>3<'], ['<Qnom_Ch>1.5<', '<Qnom_Ch>0.2<'])
    const { office, hours } = await simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { indicators: ['cep'], hours: 'all' })
    expect(office.cep.status).toBe('computed')
    // 0.2 m³/h carry 232 Wh for each K (Table 95), so the water of the hour with the most heat would leave above 100 °C.
    expect(20 + Math.max(...hours.office.map(hour => hour.heatingAskedWh)) / (998 * 1.163 * 0.2)).toBeGreaterThan(101)
  }, 90_000)
  it('is the same machine without its cooling in offices that are not cooled, as is one that cannot cool', () => {
    const name = 'Source_Ballon_Base_Thermodynamique_Elec_', off = ['<Is_Climatise>1<', '<Is_Climatise>0<'], heatsOnly = read(off, [name + 'TripleService>', name + 'DoubleService>'], ['/' + name + 'TripleService>', '/' + name + 'DoubleService>'], ['<Sys_Thermo_ts>', '<Sys_Thermo_ds>'], ['</Sys_Thermo_ts>', '</Sys_Thermo_ds>'])
    const { heating } = read(off).declaration.officeEquipment
    expect(heating.kind).toBe('AIR_TO_WATER')
    expect(heating).not.toHaveProperty('cooling')
    expect(heatsOnly.declaration.officeEquipment.heating).toEqual(heating)
  })
  it('uses the cooling cells where they stand when the choice of temperatures says otherwise (AMB-418)', () => {
    const { declaration, approximated } = read(['<Theta_Aval_Air_Eau_Fr>2<', '<Theta_Aval_Air_Eau_Fr>3<'], ['<Theta_Amont_Air_Eau_Fr>1<', '<Theta_Amont_Air_Eau_Fr>2<'])
    expect(codes(approximated)).toContain('OFFICE_COOLING_CELLS')
    expect(declaration.officeEquipment.heating).toEqual(read().declaration.officeEquipment.heating)
  })
  it.each([['OFFICE_HEATING', 'two machines', ['<Rdim>1</Rdim><Id_Source_Amont>', '<Rdim>2</Rdim><Id_Source_Amont>']], ['OFFICE_HEATING', 'a heater beside the machine', ['<Production_Stockage_ECS_Collection>', '<Generateur_Collection><Generateur_Effet_Joule/></Generateur_Collection><Production_Stockage_ECS_Collection>']],
    ['OFFICE_HEATING', 'air from ducts', ['<Source_Amont_Air>1<', '<Pvent_Gaine>40</Pvent_Gaine><Source_Amont_Air>1<']], ['OFFICE_HEATING', 'a floor for half of the rooms', ['<Rat_s_ch>1<', '<Rat_s_ch>0.5<']], ['OFFICE_COOLING', 'no value at the pivot', [' 3 0 ;0 0 0 0 0 ;0 0 0 4.2', ' 0 0 ;0 0 0 0 0 ;0 0 0 4.2']],
    ['OFFICE_WATER', 'an element that is something else', ['<Source_Ballon_Appoint_Effet_Joule>', '<Source_Ballon_Appoint_Gaz>'], ['</Source_Ballon_Appoint_Effet_Joule>', '</Source_Ballon_Appoint_Gaz>']], ['OFFICE_WATER', 'taps that hang on another plant', ['<Type_Reseau_Intergroupe_ECS>0<', '<Type_Reseau_Intergroupe_ECS>1<']],
    ['OFFICE_AIR_TREATMENT', 'a humidifier that works in winter', ['<Type_Humidification>1<', '<Is_ChaudHR>1</Is_ChaudHR><Type_Humidification>1<']]])('has no Cep (%s) with %s', (code, _, ...pairs) => {
    const { declaration, withoutCep } = read(...pairs)
    expect(codes(withoutCep)).toContain(code)
    expect(declaration.officeEquipment).not.toHaveProperty('heating')
    expect(declaration.officeEquipment).not.toHaveProperty('hotWater')
  })
})
