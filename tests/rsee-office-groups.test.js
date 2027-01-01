// The DH of offices and higher education in one or several groups from a study file (AMB-486 and AMB-488). All files are invented.
import { expect, it } from 'vitest'
import { compileBioclimatic, importRsee, importRseeOffice, importRseeOfficeGroups, simulate, simulateGroups, siteOf, teachingClimate } from '../dist/index.js'
import { change, electricOffice, networkOffice, officeFile } from './rsee-office-file.js'
import { aired, cut, cutOf, equipped, floorArea, taught, recirculating, twoUnits, withUnits } from './rsee-office-groups-file.js'
import { syntheticRsee } from './rsee-fixture.js'

const codes = notes => notes.map(({ code }) => code)
const dhOf = async ({ groups }) => {
  const climate = teachingClimate(siteOf(groups[0].declaration)), studies = groups.map(({ declaration }) => compileBioclimatic(declaration, climate))
  return (await simulateGroups(studies)).groups.map(({ dh }) => dh.value)
}

// The second case also cuts the unit in two, and both groups are on both: that is still the DH of one group on one unit (AMB-573).
it.each([['offices', text => text, text => text, ['unit-1'], 100], ['higher education', taught, twoUnits, ['unit-1', 'unit-3'], 50]])('gives the DH of %s in two alike groups on the same units, which is that of one group', async (_, as, cutUnits, names, inUseW) => {
  const two = importRseeOfficeGroups(cutUnits(as(cut(0.25, 0.75)))), one = importRseeOfficeGroups(as(cut(1)))
  expect(two.groups.map(({ blockers }) => blockers)).toEqual([[], []])
  for (const { declaration, mapped, approximated } of two.groups) {
    const { unit, otherUnits = [] } = declaration.officeEquipment.ventilation
    expect([unit, ...otherUnits]).toMatchObject(names.map(sharedAs => ({ sharedAs, fans: { supply: { inUseW }, extract: { inUseW: 0.9 * inUseW } } })))
    expect(codes(mapped)).toContain('SHARED_UNIT')
    // The tank that the text assumes serves the building, so both groups name it (§9.24).
    expect(declaration.officeEquipment.hotWater).toEqual({ kind: 'NONE_IN_THE_PROJECT' })
    expect(codes(approximated)).toEqual(expect.arrayContaining(['HEATING_REPRESENTED', 'HOT_WATER_ASSUMED']))
  }
  expect(one.groups[0].declaration.officeEquipment.ventilation.unit).not.toHaveProperty('sharedAs')
  expect(two.envelope).toEqual(importRsee(as(cut(0.25, 0.75))))
  const [whole] = await dhOf(one)
  for (const value of await dhOf(two)) expect(value).toBeCloseTo(whole, 6)
}, 90000)

it('gives each unit of the same rooms whose air water warms its own circuit, and refuses one circuit for two (AMB-573)', () => {
  const both = twoUnits(networkOffice()), pipes = both.lastIndexOf('<Distribution_CTA_Chaud_Collection>'), end = '</Distribution_CTA_Chaud_Collection><Is_Prechaud>1<'
  const first = both.slice(0, pipes) + both.slice(pipes).replace(/<Distribution_CTA_Chaud_Collection>.*?<\/Distribution_CTA_Chaud_Collection><Is_Prechaud>1</s, '<Is_Prechaud>0<')
  expect(both).toContain(end)
  const [twice, one] = [both, first].map(file => importRseeOffice(file))
  for (const { declaration: { officeEquipment: { ventilation } }, approximated } of [twice, one]) {
    expect(ventilation.otherUnits).toHaveLength(1)
    expect(codes(approximated)).toContain('SEVERAL_UNITS')
  }
  expect([twice, one].map(({ withoutCep }) => codes(withoutCep))).toEqual([[], []])
  const own = twice.declaration.officeEquipment.heating
  expect(own.otherAirUnits).toEqual([own.airUnit])
  expect(one.declaration.officeEquipment.heating).not.toHaveProperty('otherAirUnits')
  // Without the pipes of one of them nothing of the heating is read.
  const lost = both.slice(0, pipes) + both.slice(pipes).replace(/<Distribution_CTA_Chaud_Collection>.*?<\/Distribution_CTA_Chaud_Collection>/s, '')
  expect(codes(importRseeOffice(lost).withoutCep)).toContain('OFFICE_HEATING')
  const checked = declaration => compileBioclimatic(declaration, teachingClimate(siteOf(declaration))).preflight, equipment = one.declaration.officeEquipment, { unit, otherUnits } = equipment.ventilation
  for (const { declaration } of [twice, one]) expect(checked(declaration)).toMatchObject({ dh: { status: 'ready' }, thc: { status: 'ready' } })
  // One circuit is the water of one unit, in the DH as in the Cep.
  const coil = { preheating: unit.preheating ?? otherUnits[0].preheating }
  for (const [ventilation, message] of [[{ unit: { ...unit, ...coil }, otherUnits: [{ ...otherUnits[0], ...coil }] }, /otherAirUnits for each other/], [{ unit: { ...unit, ...coil, sharedAs: 'both' }, otherUnits: [] }, /all of its groups/]]) {
    const declared = heating => ({ ...one.declaration, officeEquipment: { ...equipment, heating, ventilation: { ...equipment.ventilation, ...ventilation } } }), radiators = Object.fromEntries(Object.entries(equipment.heating).filter(([name]) => name !== 'airUnit'))
    expect(checked(declared(equipment.heating)).dh).toMatchObject({ status: 'unsupported', issues: [{ message: expect.stringMatching(message) }] })
    expect(checked(declared(radiators)).dh).toMatchObject({ status: 'ready' })
  }
  // The unit of the file serves both groups, and the substation only the first. Its pipes are missing there, and the DH is not.
  const file = networkOffice(), two = cutOf(file, file.match(/<Groupe>.*?<\/Groupe>/s)[0], [0.3, 0.7]), last = two.lastIndexOf('<Id_Dist_1re>3<')
  const [{ declaration, withoutCep }] = importRseeOfficeGroups(two.slice(0, last) + two.slice(last).replace('>3<', '>4<')).groups
  expect([codes(withoutCep), checked(declaration).dh.status]).toEqual([['OFFICE_PREHEATING'], 'ready'])
})

it('reads a coil as electric when its network has no water and leads to electric heaters, also in a unit for several groups (AMB-660)', () => {
  const heater = '<Generation><Index>6</Index><Generateur_Collection><Generateur_Effet_Joule><Rdim>1</Rdim><Pmax>5</Pmax><Id_Fou_Gen>1</Id_Fou_Gen></Generateur_Effet_Joule></Generateur_Collection></Generation>'
  const network = coil => `<Distribution_CTA_Chaud><Type_2nd>0</Type_2nd><Id_Gen>6</Id_Gen><${coil}>1</${coil}></Distribution_CTA_Chaud>`, frost = '<Is_Antigel>1</Is_Antigel><T_sec_h_rep_LIM>2</T_sec_h_rep_LIM>', heatedBy = 'ELECTRICITY'
  const warm = change(electricOffice, ['<Is_Prechaud>0<', `<T_ex_prechaud>14</T_ex_prechaud><T_cons_prechaud>18</T_cons_prechaud>${frost}<Distribution_CTA_Chaud_Collection>${network('Is_Prechaud')}${network('Is_Antigel')}</Distribution_CTA_Chaud_Collection><Is_Prechaud>1<`], ['</Generation_Collection>', heater + '</Generation_Collection>'])
  const status = ({ declaration }) => compileBioclimatic(declaration, teachingClimate(siteOf(declaration))).preflight.thc.status
  const own = importRseeOffice(warm), { declaration: { officeEquipment: { ventilation, heating } } } = own
  expect(ventilation.unit).toMatchObject({ preheating: { outdoorBelowC: 14, supplyC: 18, heatedBy }, frostProtection: { staleAirAboveC: 2, heatedBy } })
  expect([heating.kind, heating.nominalPowerW, codes(own.withoutCep), status(own)]).toEqual(['ELECTRIC', 6000, [], 'ready'])
  expect(codes(own.mapped)).toContain('OFFICE_ELECTRIC_COIL')
  for (const group of importRseeOfficeGroups(cutOf(warm, warm.match(/<Groupe>.*?<\/Groupe>/s)[0], [0.3, 0.7])).groups) expect([codes(group.withoutCep), group.declaration.officeEquipment.ventilation.unit.preheating.heatedBy]).toEqual([[], heatedBy])
  // Against frost by electricity, and behind the exchanger by the water of the network.
  const both = importRseeOffice(change(networkOffice(), ['</Distribution_CTA_Chaud_Collection>', network('Is_Antigel') + '</Distribution_CTA_Chaud_Collection>' + frost], ['</Generation_Collection>', heater + '</Generation_Collection>'])), { unit } = both.declaration.officeEquipment.ventilation
  expect([unit.preheating.heatedBy, unit.frostProtection.heatedBy, codes(both.withoutCep), status(both)]).toEqual([undefined, heatedBy, [], 'ready'])
  // Steam by electricity has a network of its own, and water that evaporates needs none. Without its humidity nothing is known of the humidifier (AMB-661).
  const moist = (type, more) => importRseeOffice(change(warm, ['<Type_Humidification_Ete>', `<Is_ChaudHR>1</Is_ChaudHR><Type_Humidification>${type}</Type_Humidification>${more}<Type_Humidification_Ete>`], [network('Is_Antigel'), network('Is_Antigel') + network('Is_ChaudHR')]))
  for (const [type, humidifier] of [[0, { by: 'STEAM', humidity: 0.006, heatedBy }], [1, { by: 'EVAPORATION', humidity: 0.006 }]]) {
    const read = moist(type, '<W_cons>0.006</W_cons>')
    expect([read.declaration.officeEquipment.ventilation.unit.humidifier, codes(read.withoutCep), codes(read.mapped).includes('OFFICE_HUMIDIFIER'), status(read)]).toEqual([humidifier, [], true, 'ready'])
  }
  expect(codes(moist(0, '').withoutCep)).toEqual(['OFFICE_AIR_TREATMENT'])
  // Water from a boiler that is not there stays a gap.
  expect(codes(importRseeOffice(warm.replaceAll('<Type_2nd>0<', '<Type_2nd>1<')).withoutCep)).toContain('OFFICE_PREHEATING')
})

it('gives the Cep of groups that share their heaters and their tank, which is that of one group (AMB-492)', async () => {
  // One fan draws air out of the toilets of both, and air comes in through inlets (AMB-585 and AMB-586).
  // Their unit blows air from the rooms in again (AMB-587).
  // The first of the two is marked as the Hall. Alike groups pass it no air, so that changes nothing (AMB-470).
  const two = importRseeOfficeGroups(recirculating(aired(equipped(0.25, 0.75), 0.25, 0.75)).replace('<SU>', '<Is_Hall>1</Is_Hall><SU>')), one = importRseeOfficeGroups(recirculating(aired(equipped(1), 1)))
  const airOf = ({ groups }) => groups.map(({ declaration: { officeEquipment: { ventilation: { airInlets, extractOnly: [{ fan }] } } } }) => [airInlets.module, fan.inUseW, fan.whenEmptyW])
  expect([airOf(two), airOf(one)]).toEqual([[[150, 3, 2.75], [450, 9, 8.25]], [[600, 12, 11]]].map(groups => groups.map(values => values.map(value => expect.closeTo(value, 9)))))
  expect([two.options, one.options]).toEqual([{ hall: { groupId: two.groups[0].declaration.building.zones[0].groups[0].id } }, {}])
  for (const { declaration: { officeEquipment: own }, mapped, approximated, withoutCep } of two.groups) {
    expect(withoutCep).toEqual([])
    expect(codes(mapped)).toContain('SHARED_PLANT')
    expect(codes(approximated)).toEqual(expect.arrayContaining(['OFFICE_AIR_INLETS', 'SHARED_EXTRACTION', 'OFFICE_RECIRCULATION']))
    expect([own.heating, own.hotWater]).toMatchObject([{ kind: 'ELECTRIC', sharedAs: 'heaters-5', nominalPowerW: 6000 }, { kind: 'ELECTRIC_TANKS', sharedAs: 'tank-8', volumeL: 100 }])
  }
  const { heating, hotWater } = one.groups[0].declaration.officeEquipment
  expect([heating.sharedAs, hotWater.sharedAs]).toEqual([undefined, undefined])
  // By hand: two networks of 3 m behind each of the two records of taps, and two of 1 m outside behind the second.
  expect(hotWater).toMatchObject({ needAreaM2: expect.closeTo(floorArea, 9), pipes: { lengthM: 12, outside: { lengthM: 2, bufferFactor: 1 } } })
  const climate = teachingClimate(siteOf(one.groups[0].declaration)), cepOf = async ({ groups, options }) => (await simulateGroups(groups.map(({ declaration }) => compileBioclimatic(declaration, climate)), { indicators: ['cep'], ...options })).cep.value
  const [split, whole] = [await cepOf(two), await cepOf(one)]
  expect(split).toBeCloseTo(whole, 5)
}, 90000)

it('has no Cep for any group when the equipment of one is not calculated', () => {
  const file = equipped(0.25, 0.75), at = file.lastIndexOf('<Type_Pgrm_Ch>2<'), broken = importRseeOfficeGroups(file.slice(0, at) + file.slice(at).replace('<Type_Pgrm_Ch>2<', '<Type_Pgrm_Ch>0<'))
  expect(broken.groups.map(({ withoutCep }) => codes(withoutCep))).toEqual([[], ['OFFICE_HEATING']])
  expect(codes(broken.groups[0].approximated)).toContain('NO_CEP_OF_GROUPS')
  // Their tank stays for the DH of both.
  expect(broken.groups.map(({ declaration: { officeEquipment: own } }) => [own.heating, own.hotWater.sharedAs])).toEqual([[undefined, 'tank-8'], [undefined, 'tank-8']])
  // Heaters that are always connected share one season, which is not calculated for offices (Eqs. 839 and 840).
  const joined = importRseeOfficeGroups(equipped(0.25, 0.75).replace('<Index>5</Index><Generateur', '<Index>5</Index><Idraccord_Reseau_Gen>1</Idraccord_Reseau_Gen><Generateur'))
  expect(joined.groups.map(({ withoutCep }) => codes(withoutCep))).toEqual([['OFFICE_HEATING'], ['OFFICE_HEATING']])
})

it('reads indoor units in one group beside heaters that also heat a group without cooling (AMB-494 and AMB-495)', async () => {
  const { groups, envelope } = importRseeOfficeGroups(withUnits()), [warm, cooled] = groups
  expect(groups.map(({ withoutCep, blockers }) => [...withoutCep, ...blockers])).toEqual([[], []])
  expect(groups.map(({ declaration }) => declaration.building.zones[0].isCooled)).toEqual([false, true])
  expect(envelope.declaration.building.zones[0].isCooled).toBe(true)
  expect(codes(cooled.mapped)).toEqual(expect.arrayContaining(['OFFICE_AIR_UNITS', 'SHARED_PLANT']))
  expect(codes(cooled.approximated)).toContain('ROOMS_WITHOUT_EMITTER')
  expect(codes(warm.approximated)).not.toContain('COOLING_SWITCHED_OFF')
  const { heating, heatingEmitter } = cooled.declaration.officeEquipment
  expect(heatingEmitter).toBeUndefined()
  expect(heating).toMatchObject({ kind: 'REVERSIBLE_AIR_TO_AIR', machine: { identicalMachines: 1, heating: { performance: { cop: [[4]], absorbedPowerW: [[1500]], nominalHeatingPowerAt7W: 6000 } }, cooling: { performance: { eer: [[2.9]] }, nominalCoolingPowerW: 6380 } },
    units: [{ heating: { servedAreaRatio: 0.38, spatialClass: 'B2' }, cooling: { servedAreaRatio: 0.38 }, fans: { control: 'STOPS_WITHOUT_NEED', highSpeedW: 40, lowSpeedW: 5, middleSpeedM3PerHour: 400 } }],
    heaters: [{ servedAreaRatio: 0.6, nominalPowerW: 6000, sharedAs: 'heaters-5' }] })
  const climate = teachingClimate(siteOf(warm.declaration)), report = await simulateGroups(groups.map(({ declaration }) => compileBioclimatic(declaration, climate)), { indicators: ['dh', 'finalEnergy', 'cep'] })
  expect(report.cep.value).toBeGreaterThan(0)
  expect(report.groups.map(({ office }) => office.finalEnergy.detail.uses.cooling > 0)).toEqual([false, true])
}, 90000)

it.each([['fans by hand', ['<Gest_vcv>3<', '<Gest_vcv>1<']], ['units on water', ['<Type_2nd>0<', '<Type_2nd>1<']], ['ducts to the machine', ['<Source_Amont_Air>1<', '<Source_Amont_Air>2<']]])('has no Cep with %s', (_, pair) => {
  const { groups } = importRseeOfficeGroups(withUnits(pair))
  expect(codes(groups[1].withoutCep)).toEqual(['OFFICE_HEATING', 'OFFICE_COOLING'])
})

it('says that a length beside the code of the default is not used', () => {
  const file = equipped(1).replaceAll('<delta_lvc>0<', '<delta_lvc>1<'), [{ declaration, approximated }] = importRseeOfficeGroups(file).groups
  expect(declaration.officeEquipment.hotWater.pipes.lengthM).toBe('DEFAULT')
  expect(codes(approximated)).toContain('WATER_PIPE_LENGTHS')
})

it('reads offices in one group as importRseeOffice does', async () => {
  const [{ declaration }] = importRseeOfficeGroups(officeFile).groups, alone = importRseeOffice(officeFile).declaration
  expect(declaration.officeEquipment).toEqual(alone.officeEquipment)
  expect(declaration.building).toEqual(alone.building)
})

it('declares no lamps on desks in higher education, and says that one DH of it was compared', async () => {
  const { groups: [{ declaration, approximated }] } = importRseeOfficeGroups(taught(officeFile).replace('<Locaux_Universite>6<', '<Locaux_Universite>0<'))
  expect(declaration.building.zones[0].groups[0].roomLighting.locals.filter(({ lamps }) => lamps.desk !== undefined)).toEqual([])
  expect(codes(approximated)).toContain('TEACHING_DH_ONE_STUDY')
  const { dh } = await simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh'] })
  expect(dh.status).toBe('computed')
}, 60000)

it('takes the code of a control beside the factor 1, and says so (AMB-488)', () => {
  const read = text => importRseeOfficeGroups(text).groups[0], plain = read(officeFile), contradicted = read(officeFile.replaceAll('<Cndbnr_Value>0.8<', '<Cndbnr_Value>1<'))
  expect(contradicted.declaration.officeEquipment).toEqual(plain.declaration.officeEquipment)
  expect(codes(contradicted.approximated)).toContain('CONTROL_CONTRADICTED')
  expect(codes(plain.approximated)).not.toContain('CONTROL_CONTRADICTED')
  expect(codes(read(officeFile.replace('<Cndbnr_Value>0.8<', '<Cndbnr_Value>0.6<')).blockers)).toEqual(['OFFICE_VENTILATION_VALUES'])
})

it('names an option of the program that nothing explains, and what stands in the way', () => {
  const option = importRseeOfficeGroups(change(officeFile, ['</Simu>', '<Option_Sensibilite>3</Option_Sensibilite></Simu>']))
  expect(codes(option.groups[0].blockers)).toEqual([])
  expect(codes(option.groups[0].approximated)).toContain('RUN_OPTION')
  // Inlets of the groups that open at other pressures (p. 150).
  const mixed = aired(cut(0.4, 0.6), 0.4, 0.6), at = mixed.lastIndexOf('<Entree_Air_Collection>')
  const both = importRseeOfficeGroups(mixed.slice(0, at) + mixed.slice(at).replaceAll(/<Type_entree_air>0<\/Type_entree_air><Module>/g, '<Type_entree_air>1</Type_entree_air><Module_2>99</Module_2><Delta_P1_AR>20</Delta_P1_AR><Delta_P2_AR>100</Delta_P2_AR><Module_1>').replaceAll('</Module>', '</Module_1>'))
  for (const { declaration, blockers } of both.groups) {
    expect(declaration).toBeUndefined()
    expect(codes(blockers)).toEqual(['AIR_INLET_TYPE'])
  }
  expect(() => importRseeOfficeGroups(syntheticRsee({}))).toThrow(/homes/)
})
