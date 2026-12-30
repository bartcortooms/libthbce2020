// The DH of offices and higher education in one or several groups from a study file (AMB-486 and AMB-488). All files are invented.
import { expect, it } from 'vitest'
import { compileBioclimatic, importRsee, importRseeOffice, importRseeOfficeGroups, simulate, simulateGroups, siteOf, teachingClimate } from '../dist/index.js'
import { change, officeFile } from './rsee-office-file.js'
import { syntheticRsee } from './rsee-fixture.js'

const codes = notes => notes.map(({ code }) => code)
const [group] = officeFile.match(/<Groupe>.*?<\/Groupe>/s), [toilets] = group.match(/<Bouche_Conduit>(?:(?!<\/Bouche_Conduit>).)*<Id_Systeme_Mecanique>2<.*?<\/Bouche_Conduit>/s)
/** The offices of the file with one balanced unit alone, cut into groups of these shares. The fans stay those of the whole. */
const cut = (...shares) => officeFile.replace(group, () => shares.map(share => group.replace(toilets, '')
  .replace(/<(SU|V|Ak|Ab|Ll|Qv_occ|A_cond_rep|A_cond_souf|Qv_rep_occ|Qv_souf_occ|Qspec_rep_rafnoc|Qspec_souf_rafnoc|Qv_occ_BBIO|Qv_inocc_BBIO)>([\d.]+)</g, (_, name, value) => `<${name}>${share * value}<`)).join(''))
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
    expect(codes(approximated)).toEqual(expect.arrayContaining(['NO_CEP_OF_GROUPS', 'HOT_WATER_NOT_COUNTED']))
  }
  expect(one.groups[0].declaration.officeEquipment.ventilation.unit).not.toHaveProperty('sharedAs')
  expect(two.envelope).toEqual(importRsee(as(cut(0.25, 0.75))))
  // The hot water of several groups is not counted, so it is left out of the one group too.
  delete one.groups[0].declaration.officeEquipment.hotWater
  const [whole] = await dhOf(one)
  for (const value of await dhOf(two)) expect(value).toBeCloseTo(whole, 6)
}, 90000)

it('reads offices in one group as importRseeOffice does, without what a Cep needs', async () => {
  const [{ declaration }] = importRseeOfficeGroups(officeFile).groups, alone = importRseeOffice(officeFile).declaration
  expect(declaration.officeEquipment).toEqual(alone.officeEquipment)
  expect(declaration.building).toEqual(alone.building)
})

it('declares no lamps on desks in higher education, and says that no DH of it was compared', async () => {
  const { groups: [{ declaration, approximated }] } = importRseeOfficeGroups(taught(officeFile).replace('<Locaux_Universite>6<', '<Locaux_Universite>0<'))
  expect(declaration.building.zones[0].groups[0].roomLighting.locals.filter(({ lamps }) => lamps.desk !== undefined)).toEqual([])
  expect(codes(approximated)).toContain('TEACHING_DH_NOT_COMPARED')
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
