// The DH of offices and higher education in one or several groups from a study file (AMB-486 and AMB-488). All files are invented.
import { expect, it } from 'vitest'
import { compileBioclimatic, importRsee, importRseeOffice, importRseeOfficeGroups, simulate, simulateGroups, siteOf, teachingClimate } from '../dist/index.js'
import { airGeneration, airPipes, change, electricOffice, indoorUnit, officeFile } from './rsee-office-file.js'
import { syntheticRsee } from './rsee-fixture.js'

const codes = notes => notes.map(({ code }) => code)
const [group] = officeFile.match(/<Groupe>.*?<\/Groupe>/s), [toilets] = group.match(/<Bouche_Conduit>(?:(?!<\/Bouche_Conduit>).)*<Id_Systeme_Mecanique>2<.*?<\/Bouche_Conduit>/s)
/** The offices of the file with one balanced unit alone, cut into groups of these shares. The fans stay those of the whole. */
const cutOf = (file, own, shares) => file.replace(own, () => shares.map(share => own.replace(toilets, '')
  .replace(/<(SU|V|Ak|Ab|Ll|Qv_occ|A_cond_rep|A_cond_souf|Qv_rep_occ|Qv_souf_occ|Qspec_rep_rafnoc|Qspec_souf_rafnoc|Qv_occ_BBIO|Qv_inocc_BBIO)>([\d.]+)</g, (_, name, value) => `<${name}>${share * value}<`)).join('')), cut = (...shares) => cutOf(officeFile, group, shares)
/** The same as a building for higher education: classrooms, a meeting room, circulation and toilets. */
const taught = text => change(text.replace(/<Locaux_Bureau>(\d)<\/Locaux_Bureau>/g, (_, office) => `<Locaux_Universite>${[0, 6, 1, 7][office]}</Locaux_Universite>`),
  ['<Usage>3<', '<Usage>7<'], ['</Simu>', '<Date_depot_PC>2026-07-06</Date_depot_PC></Simu>'])
const dhOf = async ({ groups }) => {
  const climate = teachingClimate(siteOf(groups[0].declaration)), studies = groups.map(({ declaration }) => compileBioclimatic(declaration, climate))
  return (await simulateGroups(studies)).groups.map(({ dh }) => dh.value)
}

it.each([['offices', text => text], ['higher education', taught]])('gives the DH of %s in two alike groups on one unit, which is that of one group', async (_, as) => {
  const two = importRseeOfficeGroups(as(cut(0.25, 0.75))), one = importRseeOfficeGroups(as(cut(1)))
  expect(two.groups.map(({ blockers }) => blockers)).toEqual([[], []])
  for (const { declaration, mapped, approximated } of two.groups) {
    expect(declaration.officeEquipment.ventilation.unit).toMatchObject({ sharedAs: 'unit-1', fans: { supply: { inUseW: 100 }, extract: { inUseW: 90 } } })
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

/** Electric offices with a tank, in groups of these shares. One tap has its pipes in the rooms, the other has some outside. */
const leaves = values => Object.entries(values).map(([name, value]) => `<${name}>${value}</${name}>`).join('')
const taps = (share, area) => '<Emetteur_ECS_Collection>' + [0.4, 0.6].map(part => `<Emetteur_ECS>${leaves({ Rat_em_e: part, nu_gr_em_e: part * area, part_em_e_mitigeur_thermo: 1, app_ecs: 1 })}<Distribution_Groupe_ECS>` +
  leaves({ nb_dist_2nd_e: 2, delta_lvc: 0, l_vc_2nd_e: 3 * share, l_hvc_2nd_e: part === 0.6 ? share : 0, d_int_2nd_e: 14, Id_Dist_Primaire: 7, Id_Et: 0 }) + '</Distribution_Groupe_ECS></Emetteur_ECS>').join('') + '</Emetteur_ECS_Collection>'
const tank = `<Generation><Index>8</Index><Pos_Gen>1</Pos_Gen><Production_Stockage_ECS_Collection><Production_Stockage>${leaves({ Type_prod_stockage: 0, nb_assembl: 1, V_tot: 100, UA_S: 0.9, Valeur_Certifiee_Justifiee_Defaut: 1, Theta_Cons: 55, Theta_Max: 65,
  type_gest_th_base: 0, Statut_Delta_Theta_Base: 1, Delta_Theta_base: 5, z_reg_base: 1 })}<Source_Ballon_Base_Collection><Source_Ballon_Base_Effet_Joule><Rdim>1</Rdim><Pmax>2</Pmax></Source_Ballon_Base_Effet_Joule></Source_Ballon_Base_Collection></Production_Stockage></Production_Stockage_ECS_Collection></Generation>`
const branch = '<Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_ECS><Index>7</Index><Type_Reseau_Intergroupe_ECS>0</Type_Reseau_Intergroupe_ECS><Id_Gen>8</Id_Gen></Distribution_Intergroupe_ECS></Distribution_Intergroupe_ECS_Collection>'
const [electric] = electricOffice.match(/<Groupe>.*?<\/Groupe>/s), floorArea = Number(electric.match(/<SU>([\d.]+)</)[1])
const equipped = (...shares) => {
  let place = 0
  return change(cutOf(electricOffice, electric, shares), ['<Generation_Collection>', '<Generation_Collection>' + tank], ['<Batiment_Collection>', branch + '<Batiment_Collection>'])
    .replaceAll('<Eclairage_Collection>', () => taps(shares[place], shares[place++] * floorArea) + '<Eclairage_Collection>')
}

it('gives the Cep of groups that share their heaters and their tank, which is that of one group (AMB-492)', async () => {
  const two = importRseeOfficeGroups(equipped(0.25, 0.75)), one = importRseeOfficeGroups(equipped(1))
  for (const { declaration: { officeEquipment: own }, mapped, withoutCep } of two.groups) {
    expect(withoutCep).toEqual([])
    expect(codes(mapped)).toContain('SHARED_PLANT')
    expect([own.heating, own.hotWater]).toMatchObject([{ kind: 'ELECTRIC', sharedAs: 'heaters-5', nominalPowerW: 6000 }, { kind: 'ELECTRIC_TANKS', sharedAs: 'tank-8', volumeL: 100 }])
  }
  const { heating, hotWater } = one.groups[0].declaration.officeEquipment
  expect([heating.sharedAs, hotWater.sharedAs]).toEqual([undefined, undefined])
  // By hand: two networks of 3 m behind each of the two records of taps, and two of 1 m outside behind the second.
  expect(hotWater).toMatchObject({ needAreaM2: expect.closeTo(floorArea, 9), pipes: { lengthM: 12, outside: { lengthM: 2, bufferFactor: 1 } } })
  const climate = teachingClimate(siteOf(one.groups[0].declaration)), cepOf = async ({ groups }) => (await simulateGroups(groups.map(({ declaration }) => compileBioclimatic(declaration, climate)), { indicators: ['cep'] })).cep.value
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

/** The same, where the last group is cooled by indoor units on 38 % of its floor and has the common electric heaters on 60 %. */
const withUnits = (...pairs) => {
  const file = change(equipped(0.25, 0.75), ['<Generation_Collection>', '<Generation_Collection>' + airGeneration], ...airPipes), at = file.lastIndexOf('<Groupe>')
  return change(file.slice(0, at) + change(file.slice(at).replace(/<Emetteur>(?:(?!<\/Emetteur>).)*<\/Emetteur>/s, indoorUnit(0.38)), ['<Is_Climatise>0<', '<Is_Climatise>1<'], ['<Type_Pgrm_Ch>2</Type_Pgrm_Ch>', '<Type_Pgrm_Ch>2</Type_Pgrm_Ch><Type_Pgrm_Fr>2</Type_Pgrm_Fr>']), ...pairs)
}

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
  // One fan for the toilets of two groups.
  const both = importRseeOfficeGroups(officeFile.replace(group, () => group + group))
  for (const { declaration, blockers } of both.groups) {
    expect(declaration).toBeUndefined()
    expect(codes(blockers)).toEqual(['SHARED_EXTRACTION'])
  }
  expect(() => importRseeOfficeGroups(syntheticRsee({}))).toThrow(/homes/)
})
