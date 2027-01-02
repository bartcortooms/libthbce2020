// Flats above offices on one machine of a study file that also cools the offices (AMB-683). The file is invented.
import { describe, expect, it } from 'vitest'
import { closestToOfficialResults, compileBioclimatic, compileDeclaration, importRseeUses, simulateUses, siteOf, teachingClimate } from '../dist/index.js'
import { joined, sharedPump } from './rsee-homes.js'
import { circuitsOffice, coolingBesideTank } from './rsee-office-file.js'
import { dated, withoutTaps } from './rsee-mixed-file.js'

const pump = 'Source_Ballon_Base_Thermodynamique_Elec_'
/** The machine of the flats has the record of one that also cools, with the class of the emitters of the offices. */
const homesOf = more => sharedPump(4, { ...more, machine: { Typo_Emetteur_Ch: 3, Sys_Thermo_ts: 1 } }).replaceAll(pump + 'DoubleService', pump + 'TripleService').replace(`</${pump}TripleService>`, coolingBesideTank + `</${pump}TripleService>`).replace('<Pos_Gen>0<', '<Pos_Gen>1<').replace('<Type_Gestion_Chaud_Gen>2<', '<Type_Gestion_Froid_Gen>2</Type_Gestion_Froid_Gen><Type_Gestion_Chaud_Gen>2<')
const offices = withoutTaps(dated(circuitsOffice())), [cold] = offices.match(/<Distribution_Intergroupe_Froid_Collection>.*<\/Distribution_Intergroupe_Froid_Collection>/s)
/** The machine of the offices goes, and all that hung on it hangs on that of the flats, which has number 7. */
const fileOf = more => joined(homesOf(more), offices).replace(/<Generation><Index>106<.*?<\/Generation>/s, '').replaceAll('<Id_Gen>106<', '<Id_Gen>7<')
  .replace('</Distribution_Intergroupe_Chaud_Collection>', '</Distribution_Intergroupe_Chaud_Collection>' + cold.replace('<Index>4<', '<Index>104<').replace('<Id_Gen>6<', '<Id_Gen>7<'))

describe('a machine of a study file that heats flats and offices and cools the offices (AMB-683)', () => {
  it.each([['electric heaters', { heaters: true }, { nominalPowerW: 10000 }], ['gas boilers', { backup: 'boiler' }, { boiler: { count: 2, nominalPower: 30000 } }]])('is read with %s behind it', (_name, more, backup) => {
    const { uses, studies } = importRseeUses(fileOf(more))
    expect(uses.map(({ onCommonPlant, blockers }) => [onCommonPlant, blockers])).toEqual([[true, []], [true, []]])
    expect(studies[1].zones[0].groups[0].officeEquipment.heating).toMatchObject({ backup, cooling: { machine: {} } })
  })
  it('is read for both, with the fan coils, the floor and the electric heaters of the offices, and has a year', async () => {
    const { uses, studies, withoutCep } = importRseeUses(fileOf())
    expect([withoutCep, uses.map(({ onCommonPlant, blockers }) => [onCommonPlant, blockers])]).toEqual([[], [[true, []], [true, []]]])
    const { heating } = studies[1].zones[0].groups[0].officeEquipment
    expect(heating).toMatchObject({ connection: 'PERMANENT', cooling: { machine: { nominalCoolingPowerW: expect.any(Number) } } })
    expect(heating.emitters.map(({ kind }) => kind)).toEqual(['FAN_COIL', 'FAN_COIL', 'HEATED_FLOOR', 'ELECTRIC'])
    const climate = teachingClimate(siteOf(studies[0].zones[0].groups[0])), compiled = studies.map(({ id, zones }) => ({ id, zones: zones.map(({ groups, ...more }) => ({ ...more, groups: groups.map(own => closestToOfficialResults((own.installation ? compileDeclaration : compileBioclimatic)(own, climate))) })) }))
    const report = await simulateUses(compiled), [flat, rooms] = report.uses.map(({ zones: [{ groups: [group] }] }) => group)
    expect(rooms.office.cep.reasons ?? []).toEqual([])
    expect([flat.dh.status, rooms.dh.status, report.cep.status]).toEqual(Array(3).fill('computed'))
    expect(rooms.office.cep.detail.finalKWhPerM2.cooling).toBeGreaterThan(0)
  }, 120000)
})
