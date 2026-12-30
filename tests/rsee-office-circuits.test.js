// AMB-421 to AMB-425: a study file of offices with fan coils, a floor and an electric heater, two machines for their water, a unit with coils and a lift. The offices and the machines are invented.
import { describe, expect, it } from 'vitest'
import { compileBioclimatic, importRseeOffice, simulate, siteOf, teachingClimate } from '../dist/index.js'
import { circuitsOffice } from './rsee-office-file.js'

const read = (...pairs) => importRseeOffice(circuitsOffice(...pairs)), codes = notes => notes.map(note => note.code)
const yearOf = declaration => simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh', 'finalEnergy', 'cep'], hours: 'all' })

describe('machines behind several circuits in the file of an office', () => {
  it('has the emitters, their circuits, the machines, the coils and the lift', () => {
    const { declaration, mapped, approximated, blockers, withoutCep } = read(), { heating, heatingEmitter, lifts, ventilation } = declaration.officeEquipment
    expect([blockers, withoutCep]).toEqual([[], []])
    for (const code of ['OFFICE_CIRCUITS', 'OFFICE_LIFTS_COUNTED', 'PREHEATING_COIL', 'FROST_COIL']) expect(codes(mapped)).toContain(code)
    for (const code of ['HEATING_REPRESENTED', 'WINTER_AIR_TREATMENT', 'ROOMS_WITHOUT_EMITTER']) expect(codes(approximated)).not.toContain(code)
    expect(codes(approximated)).toContain('OUTDOOR_PLANT')
    expect(heatingEmitter).toBeUndefined()
    const temporalControl = { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' }
    expect(heating).toMatchObject({ kind: 'AIR_TO_WATER_CIRCUITS', restart: 'CLOCK_WITH_ROOM_CONTROL',
      machine: { identicalMachines: 2, idleRatio: { status: 'SOURCE_DEFAULT' }, compressor: { kind: 'ON_OFF', emitterTypology: 3 }, limits: { selector: 'NONE' }, performance: { cop: [[3.9]], absorbedPowerW: [[2000]], nominalHeatingPowerAt7W: 7800 } },
      cooling: { restart: 'CLOCK_WITH_ROOM_CONTROL', machine: { nominalCoolingPowerW: 6380, performance: { eer: [[2.9]] } } },
      commonPipes: { warm: [{ id: 'warm-6', heatedLengthM: 4, unheatedLengthM: 12, pumpPowerW: 60 }, { id: 'warm-7' }], cold: [{ id: 'cold-4', unheatedLinearUWattsPerMK: 0.25 }] },
      airUnit: { warm: { nominalFlowM3PerHour: 0.3, pumpPowerW: 25, pipes: { unheatedLengthM: 6 } }, cold: { nominalFlowM3PerHour: 0.6, unheatedLengthM: 6 } } })
    expect(heating).not.toHaveProperty('bufferFactor')
    expect(heating.emitters.map(({ kind }) => kind)).toEqual(['FAN_COIL', 'FAN_COIL', 'HEATED_FLOOR', 'ELECTRIC'])
    expect(heating.emitters[0]).toMatchObject({ fans: { control: 'BY_HAND', highSpeedW: 40, middleSpeedW: 20, lowSpeedW: 5, highSpeedM3PerHour: 600, middleSpeedM3PerHour: 400, lowSpeedM3PerHour: 200 },
      heating: { servedAreaRatio: 0.35, spatialClass: 'B2', temporalControl, commonPipes: 'warm-6', circuit: { temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 48 }, designDropK: 8, residualFlowM3PerHour: 0.02, pipes: { heatedLengthM: 15 } } },
      cooling: { servedAreaRatio: 0.5, commonPipes: 'cold-4', circuit: { temperatureControl: { kind: 'CONSTANT_DEPARTURE', departureC: 8 }, nominalDifferenceK: -4 } } })
    expect(heating.emitters[2]).toMatchObject({ servedAreaRatio: 0.3, backLossFraction: 0.05, commonPipes: 'warm-7' })
    expect(heating.emitters[3]).toMatchObject({ servedAreaRatio: 0.1, nominalPowerW: 6000 })
    expect(ventilation.unit).toMatchObject({ frostProtection: { staleAirAboveC: 0 }, preheating: { outdoorBelowC: 14, supplyC: 18 }, precooling: { outdoorAboveC: 24, supplyC: 20, coilWaterC: 12 } })
    expect(lifts).toEqual([{ id: 'lift-1', kind: 'GEARLESS', loadKg: 500, speedMPerS: 1, travelM: 7, floors: 2, balance: 0.5, standby: 'DEFAULT' }])
  })

  it('has a Cep with all of it, and a DH', async () => {
    const { office, dh, hours } = await yearOf(read().declaration), { finalKWhPerM2: used, usefulAreaM2 } = office.cep.detail
    expect([dh.status, office.cep.status]).toEqual(['computed', 'computed'])
    for (const use of ['heating', 'cooling', 'ventilation', 'pumps', 'lifts']) expect(used[use], use).toBeGreaterThan(0)
    expect(office.cep.value).toBeCloseTo(2.3 * Object.values(used).reduce((sum, value) => sum + value, 0), 6)
    expect(hours.office.reduce((sum, { uses }) => sum + uses.lifts, 0) / 1000 / usefulAreaM2).toBeCloseTo(used.lifts, 9)
    // The machines never do both in one hour, and what they give is more than what the rooms ask, as pipes lose some.
    const given = side => hours.office.reduce((sum, hour) => sum + hour[side + 'GivenWh'], 0), asked = side => hours.office.reduce((sum, hour) => sum + hour[side + 'AskedWh'], 0)
    for (const side of ['heating', 'cooling']) expect(given(side)).toBeGreaterThan(asked(side))
  }, 90_000)

  it.each([
    ['OFFICE_HEATING', 'fan coils whose flow of water is the control', ['<Id_Regul_Batt>0<', '<Id_Regul_Batt>1<']],
    ['OFFICE_HEATING', 'machines inside the rooms', ['<Pos_Gen>0<', '<Pos_Gen>1<']],
    ['OFFICE_HEATING', 'air from ducts', ['<Source_Amont_Air>1<', '<Pvent_Gaine>40</Pvent_Gaine><Source_Amont_Air>1<']],
    ['OFFICE_HEATING', 'a coil without a circuit', ['<Is_Antigel>1</Is_Antigel><Is_ChaudHR>', '<Is_Antigel>0</Is_Antigel><Is_ChaudHR>']],
    ['OFFICE_AIR_TREATMENT', 'a humidifier that works in winter', ['<Is_Antigel>1</Is_Antigel><T_sec', '<Is_Antigel>1</Is_Antigel><Is_ChaudHR>1</Is_ChaudHR><T_sec']],
    ['OFFICE_LIFTS', 'an escalator', ['</Ascenseur_Collection>', '</Ascenseur_Collection><Escalator_Collection><Escalator/></Escalator_Collection>']],
    ['OFFICE_LIFTS', 'a lift without its speed', ['<V>1</V>', '']],
    ['OFFICE_COOLING', 'a cold coil that is colder than its air may be', ['<Theta_dim_fr>12<', '<Theta_dim_fr>19<']]
  ])('has no Cep (%s) with %s', (code, _, ...pairs) => {
    const { declaration, withoutCep } = read(...pairs)
    expect(codes(withoutCep)).toContain(code)
    expect(declaration.officeEquipment).not.toHaveProperty('heating')
  })
})
