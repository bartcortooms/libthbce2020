// Study files of buildings without homes: teaching, and offices in several groups. All are invented.
import { syntheticRsee } from './rsee-fixture.js'
import { change, officeFile } from './rsee-office-file.js'

const kinds = {
  // The rooms take the place of the offices, meeting rooms, circulation and toilets of the invented office (AMB-473).
  4: { field: 'Locaux_Enseignement_Primaire', rooms: [2, 5, 1, 6], flow: 720, permit: '2023-03-06' },
  5: { field: 'Locaux_Secondaire_Jour', rooms: [2, 4, 5, 7], flow: 470, permit: '2023-03-06' },
  7: { field: 'Locaux_Universite', rooms: [2, 4, 1, 7], flow: 740, permit: '2026-07-06' }
}
/** With what a study would have found. */
const offices = () => syntheticRsee({ buildings: [{ usage: 3, exact: true }], full: true })
/** Offices as a building of another use. */
function asUse(file, usage) {
  const { field, rooms, flow } = kinds[usage]
  return change(file.replace(/<Locaux_Bureau>(\d)<\/Locaux_Bureau>/g, (_, office) => `<${field}>${rooms[office]}</${field}>`).replaceAll('<Qv_occ_BBIO>400<', `<Qv_occ_BBIO>${flow}<`), ['<Usage>3<', `<Usage>${usage}<`])
}
/** A building of one use without its equipment, with its zone in one group or in several alike. */
export function roomsFile(usage, groups = 1, permit = kinds[usage]?.permit) {
  const [group] = offices().match(/<Groupe>.*?<\/Groupe>/s),
    several = change(offices(), [group, group.repeat(groups)])
  if (usage === 3) return several
  return change(asUse(several, usage), ['</Simu>', `<Date_depot_PC>${permit}</Date_depot_PC></Simu>`])
}

const [office] = officeFile.match(/<Groupe>.*?<\/Groupe>/s), [toilets] = office.match(/<Bouche_Conduit>(?:(?!<\/Bouche_Conduit>).)*<Id_Systeme_Mecanique>2<.*?<\/Bouche_Conduit>/s)
const divided = /<(SU|V|Ak|Ab|Ll|Qv_occ|A_cond_rep|A_cond_souf|Qv_rep_occ|Qv_souf_occ|Qspec_rep_rafnoc|Qspec_souf_rafnoc|Qv_occ_BBIO|Qv_inocc_BBIO)>([\d.]+)</g
/**
 * Offices (3) or higher education (7) of 100 m² with the equipment for their DH: one balanced unit for groups of these shares. Each group has more
 * powerful lamps than the one before it, and the file has a DH for each. With `extraction` the toilets of all groups have one fan.
 */
export function equippedFile(usage, shares = [0.25, 0.75], { extraction = false } = {}) {
  const groups = shares.map((share, i) => (extraction ? office : change(office, [toilets, '']))
    .replace(divided, (_, name, value) => `<${name}>${share * value}<`).replace(/<Pecl_tot>([\d.]+)/g, (_, power) => `<Pecl_tot>${(i + 1) * power}`))
  const found = shares.map((_, i) => `<Sortie_Groupe_D><Index>${i + 1}</Index><O_NbDegresHeures>${700 + 200 * i}</O_NbDegresHeures><O_NbDegresHeures_max>${usage === 3 ? 1150 : 900}</O_NbDegresHeures_max></Sortie_Groupe_D>`).join('')
  const file = change(officeFile, [office, groups.join('')], ['</Simu>', `<Date_depot_PC>${kinds[usage]?.permit ?? '2025-02-01'}</Date_depot_PC></Simu>`],
    ['</Sortie_Projet>', '<Sortie_Batiment_D_Collection><Sortie_Batiment_D><Index>1</Index><Sortie_Zone_D_Collection><Sortie_Zone_D><Index>1</Index>' +
      `<Sortie_Groupe_D_Collection>${found}</Sortie_Groupe_D_Collection></Sortie_Zone_D></Sortie_Zone_D_Collection></Sortie_Batiment_D></Sortie_Batiment_D_Collection></Sortie_Projet>`])
  return usage === 3 ? file : asUse(file, usage)
}
