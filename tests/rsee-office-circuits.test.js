// AMB-421 to AMB-425: a study file of offices with fan coils, a floor and an electric heater, two machines for their water, a unit with coils and a lift. The offices and the machines are invented.
import { describe, expect, it } from 'vitest'
import { compileBioclimatic, importRseeOffice, simulate, siteOf, teachingClimate } from '../dist/index.js'
import { loadFast } from '../fast/index.js'
import { backedOffice, circuitsOffice, radiatorOffice, radiatorsAndTank } from './rsee-office-file.js'
import { recirculating } from './rsee-office-groups-file.js'

const read = (...pairs) => importRseeOffice(circuitsOffice(...pairs)), codes = notes => notes.map(note => note.code)
const yearOf = declaration => simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh', 'finalEnergy', 'cep'], hours: 'all' })

/** The same file with a unit that heats and cools the rooms of the first fan coil by their need, with its air: the emitter stands in the outlet of the unit (AMB-658). */
const byNeed = (type, ...pairs) => {
  const text = recirculating(circuitsOffice(), type), [first] = text.match(/<Emetteur>.*?<\/Emetteur>/s)
  const blown = first.replace('<Gest_vcv>1<', '<Gest_vcv>0<').replace(/<Distribution_Groupe_Chaud>.*<\/Distribution_Groupe_Froid>/s, '')
  return [['<Type_Bouche_Conduit>1</Type_Bouche_Conduit>', `<Emetteur_Collection>${blown}</Emetteur_Collection><Type_Bouche_Conduit>1</Type_Bouche_Conduit>`], ['<Theta_dim_fr>', '<Theta_souf_nom_chaud>35</Theta_souf_nom_chaud><Theta_souf_nom_froid>14</Theta_souf_nom_froid><Theta_dim_fr>'], ...pairs]
    .reduce((file, [from, to]) => { expect(file).toContain(from); return file.replace(from, to) }, text.replace(first, ''))
}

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

  it('has a unit that heats and cools its rooms by the temperature or the flow of its air, and a year of it (AMB-658)', async () => {
    const [warmer, faster] = [3, 4].map(type => importRseeOffice(byNeed(type)))
    for (const { blockers, withoutCep, approximated, declaration } of [warmer, faster]) {
      expect([blockers, withoutCep]).toEqual([[], []])
      expect(codes(approximated)).toContain('OFFICE_UNIT_BY_NEED')
      expect(declaration.officeEquipment.heating.emitters.map(({ kind }) => kind)).toEqual(['FAN_COIL', 'HEATED_FLOOR', 'ELECTRIC', 'SUPPLIED_AIR'])
      expect(declaration.officeEquipment.heating.emitters[3]).toMatchObject({ heating: { servedAreaRatio: 0.35, spatialClass: 'B2' }, cooling: { servedAreaRatio: 0.5 } })
      for (const coil of ['preheating', 'precooling']) expect(declaration.officeEquipment.ventilation.unit).not.toHaveProperty(coil)
    }
    expect(warmer.declaration.officeEquipment.ventilation.unit.recirculation.coils).toEqual({ heating: {}, cooling: { coilWaterC: 12 } })
    expect(faster.declaration.officeEquipment.ventilation.unit.recirculation.coils).toEqual({ heating: { supplyC: 35 }, cooling: { supplyC: 14, coilWaterC: 12 } })
    const { office, hours, diagnostics } = await yearOf(faster.declaration), worked = hours.office.filter(({ roomsByUnit }) => roomsByUnit?.timeShare > 0)
    expect(office.cep.status).toBe('computed')
    expect(worked.length).toBeGreaterThan(100)
    for (const { roomsByUnit: { timeShare } } of worked) expect(timeShare).toBeLessThanOrEqual(1)
    // The air had to be colder than the coil, 14 °C, for more than six hours in a row (p. 394). Nothing of that kind happens where it is warmer.
    const colder = hours.office.map(({ roomsByUnit }) => roomsByUnit?.coldAirC < 14), rows = colder.map(String).join('').match(/(true)+/g).map(row => row.length / 4)
    expect(office.finalEnergy.detail.suppliedAirBeyondLimits.cold).toEqual({ limitC: 14, hours: colder.filter(Boolean).length, longestInARow: Math.max(...rows) })
    expect(diagnostics.messages.filter(({ text, message }) => (text ?? message).includes('Eq. 605')).map(({ count }) => count)).toEqual([rows.filter(row => row > 6).length])
    for (const side of ['heating', 'cooling']) expect(hours.office.reduce((sum, hour) => sum + hour[side + 'GivenWh'] - hour[side + 'AskedWh'], 0), side).toBeGreaterThan(0)
  }, 90_000)

  it.each([
    ['a flow that has no temperature to blow', 4, ['<Theta_souf_nom_chaud>35</Theta_souf_nom_chaud>', '']], ['an outlet that says nothing of cooling', 3, ['<Is_emetteur_froid>1<', '<Is_emetteur_froid>0<']],
  ])('has no Cep with %s', (_, type, pair) => {
    const text = byNeed(type), at = pair[0].startsWith('<Theta') ? 0 : text.indexOf('<Emetteur_Collection>', text.indexOf('<Bouche_Conduit>'))
    const { withoutCep, blockers } = importRseeOffice(text.slice(0, at) + text.slice(at).replace(...pair))
    expect([blockers, codes(withoutCep)]).toEqual([[], ['OFFICE_UNIT_COILS']])
  })

  it('has the steam of a humidifier on the circuit of its unit, and none in a unit that follows the need of the rooms (AMB-661)', () => {
    const steam = ['<Is_Antigel>1</Is_Antigel><T_sec', '<Is_Antigel>1</Is_Antigel><Is_ChaudHR>1</Is_ChaudHR><Type_Humidification>0</Type_Humidification><W_cons>0.006</W_cons><T_sec'], { declaration, withoutCep } = read(steam, ['<Is_ChaudHR>0<', '<Is_ChaudHR>1<'])
    expect([codes(withoutCep), declaration.officeEquipment.ventilation.unit.humidifier]).toEqual([[], { by: 'STEAM', humidity: 0.006 }])
    expect(codes(read(steam).withoutCep)).toContain('OFFICE_HEATING')
    const own = importRseeOffice(byNeed(3, steam))
    expect([codes(own.withoutCep), codes(own.approximated).includes('OFFICE_HUMIDIFIER_UNUSED'), own.declaration.officeEquipment.ventilation.unit.humidifier]).toEqual([[], true, undefined])
  })

  it.each([
    ['OFFICE_HEATING', 'fan coils whose flow of water is the control', ['<Id_Regul_Batt>0<', '<Id_Regul_Batt>1<']],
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

describe('radiators behind machines on outdoor air in the file of an office (AMB-676)', () => {
  const heatingOf = text => { const { blockers, withoutCep, declaration } = importRseeOffice(text); expect([blockers, withoutCep]).toEqual([[], []]); return declaration.officeEquipment }
  const radiators = { kind: 'RADIATORS', servedAreaRatio: 0.4, convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', commonPipes: 'warm-3', circuit: { temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 60 }, designDropK: 10, nominalFlowM3PerHour: 2, pumpPowerW: 20 } }
  it('has the radiators, their pipes, the coil of the unit and the machines', () => {
    const { heating, heatingEmitter, hotWater } = heatingOf(radiatorOffice())
    expect([heatingEmitter, hotWater.kind]).toEqual([undefined, 'NONE_IN_THE_PROJECT'])
    expect(heating).toMatchObject({ kind: 'AIR_TO_WATER_CIRCUITS', location: 'HEATED_VOLUME', machine: { identicalMachines: 2, compressor: { emitterTypology: 2 }, performance: { cop: [[3.9]] } }, emitters: [radiators],
      commonPipes: { warm: [{ id: 'warm-3', heatedLengthM: 80, pumpPowerW: 100 }] }, airUnit: { warm: { nominalFlowM3PerHour: 1, pumpPowerW: 30 } } })
    for (const field of ['cooling', 'bufferFactor', 'constantWaterC']) expect(heating).not.toHaveProperty(field)
    expect(heatingOf(radiatorOffice(['<Pos_Gen>1<', '<Id_Et>0</Id_Et><Pos_Gen>0<'])).heating).not.toHaveProperty('location')
  })
  it('has water of one temperature, unless that is below what the circuits need or a coil uses it (Eq. 983)', () => {
    const at = waterC => importRseeOffice(radiatorOffice(['<Type_Gestion_Chaud_Gen>2<', `<Theta_Wm_Ch>${waterC}</Theta_Wm_Ch><Type_Gestion_Chaud_Gen>1<`], [/<Distribution_CTA_Chaud_Collection>.*<\/Distribution_CTA_Chaud_Collection><Is_Prechaud>1</.exec(radiatorOffice())[0], '<Is_Prechaud>0<']))
    // The water leaves at 60 °C and comes back at 50, so its mean is 55.
    expect(at(55).declaration.officeEquipment.heating.constantWaterC).toBe(55)
    expect(codes(at(54).withoutCep)).toEqual(['OFFICE_HEATING'])
  })
  it('has the tank that the same machines warm, and a year of both', async () => {
    const { declaration } = importRseeOffice(radiatorsAndTank()), { heating, hotWater } = heatingOf(radiatorsAndTank())
    expect(heating).toMatchObject({ machine: { identicalMachines: 2, hotWater: { limits: { selector: 'NONE' }, performance: { copPivot: 3.5, absorbedPowerPivotW: 1000 } } }, emitters: [radiators] })
    expect(hotWater).toMatchObject({ kind: 'TANK_OF_THE_MACHINE', volumeL: 150, needAreaM2: 90, element: { nominalPowerW: 2000 } })
    const { office, dh } = await yearOf(declaration), { finalKWhPerM2: used } = office.cep.detail
    expect([dh.status, office.cep.status]).toEqual(['computed', 'computed'])
    for (const use of ['heating', 'hotWater', 'pumps']) expect(used[use], use).toBeGreaterThan(0)
  }, 90_000)
  it.each([
    ['a source that is not outdoor air', ['<Id_Fl_Amont>2<', '<Id_Fl_Amont>3<']], ['warm air without its fan', ['<Typologie_Emetteur_Chaud>2<', '<Typologie_Emetteur_Chaud>1<']]
  ])('has no Cep with %s', (_, pair) => expect(codes(importRseeOffice(radiatorOffice(pair)).withoutCep)).toContain('OFFICE_HEATING'))
  it('has no Cep with two tanks', () => expect(codes(importRseeOffice(radiatorsAndTank(['<nb_assembl>1<', '<nb_assembl>2<'])).withoutCep)).toEqual(['OFFICE_HEATING', 'OFFICE_WATER']))
})

describe('a machine that only heats, with electric heaters behind it and for the taps, and the panels of the project (AMB-680 to AMB-682)', () => {
  const gapsOf = (...pairs) => codes(importRseeOffice(backedOffice(...pairs)).withoutCep)
  it('has each of them, and a year of all', async () => {
    const { blockers, withoutCep, mapped, approximated, declaration } = importRseeOffice(backedOffice()), { heating, hotWater, photovoltaic } = declaration.officeEquipment
    expect([blockers, withoutCep]).toEqual([[], []])
    expect(codes(mapped)).toEqual(expect.arrayContaining(['OFFICE_CIRCUITS', 'OFFICE_WATER_HEATERS', 'OFFICE_PANELS']))
    expect(codes(approximated)).not.toContain('HOT_WATER_ASSUMED')
    expect(heating).toMatchObject({ kind: 'AIR_TO_WATER_CIRCUITS', backup: { nominalPowerW: 4000 }, machine: { identicalMachines: 1, performance: { cop: [[3.9]], absorbedPowerW: [[2000]] }, compressor: { kind: 'ON_OFF' } } })
    expect(hotWater).toMatchObject({ kind: 'ELECTRIC_WITHOUT_TANK', nominalPowerW: 4000, needAreaM2: 90 })
    expect(photovoltaic).toMatchObject({ attribution: 'PROJECT_OF_ONE_BUILDING', fields: [{ moduleCount: 20, peakPower: { status: 'SOURCE_DEFAULT', valueW: 300 }, temperatureCoefficient: { status: 'SOURCE_DEFAULT' }, noct: { status: 'SOURCE_DEFAULT' }, inverter: { acNominalPower: { kind: 'SOURCE_DEFAULT' } } }] })
    const { office, dh } = await yearOf(declaration), { finalKWhPerM2: used } = office.cep.detail
    expect([dh.status, office.cep.status]).toEqual(['computed', 'computed'])
    for (const use of ['heating', 'hotWater']) expect(used[use], use).toBeGreaterThan(0)
  }, 90_000)
  it('is refused by the fast calculation, which has neither sort of these heaters yet', async () => {
    const fast = await loadFast(), { declaration } = importRseeOffice(backedOffice()), { officeEquipment } = declaration, alone = { ...officeEquipment.heating }, climate = teachingClimate(siteOf(declaration))
    delete alone.backup
    const reasonOf = changes => fast.cep(compileBioclimatic({ ...declaration, officeEquipment: { ...officeEquipment, ...changes } }, climate))
    expect(reasonOf({})).toMatchObject({ refused: 'EQUIPMENT' })
    expect(reasonOf({ hotWater: { kind: 'NONE_IN_THE_PROJECT' } })).toMatchObject({ refused: 'EQUIPMENT', reason: expect.stringMatching(/behind the machines/) })
    expect(reasonOf({ heating: alone })).toMatchObject({ refused: 'EQUIPMENT', reason: expect.stringMatching(/without a tank/) })
  })
  it('has the same machine in either record', () => {
    const [one, other] = [backedOffice(), radiatorOffice()].map(text => importRseeOffice(text).declaration.officeEquipment.heating)
    expect({ ...one.machine, identicalMachines: 2 }).toEqual(other.machine)
  })
  it.each([
    ['heaters without priority', 'OFFICE_HEATING', ['<Type_Priorite>2<', '<Type_Priorite>1<']], ['a heater before the machine', 'OFFICE_HEATING', ['<Idpriorite_Ch>2<', '<Idpriorite_Ch>1<']],
    ['another sort of machine with one use', 'OFFICE_HEATING', ['<Sys_Thermo_Ch>1<', '<Sys_Thermo_Ch>4<']], ['a machine that only cools', 'OFFICE_HEATING', ['<Id_FouGen_Mod>1<', '<Id_FouGen_Mod>2<']]
  ])('has no Cep with %s', (_, gap, pair) => expect(gapsOf(pair)).toContain(gap))
  it('has no Cep with heaters for the taps that take turns', () => expect(gapsOf(['<Type_Priorite>1<', '<Type_Priorite>3<'])).toContain('OFFICE_WATER'))
})
