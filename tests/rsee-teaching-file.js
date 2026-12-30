// Study files of buildings without homes of which only the Bbio is calculated: teaching, and offices in several groups. All are invented.
import { syntheticRsee } from './rsee-fixture.js'
import { change } from './rsee-office-file.js'

const kinds = {
  // The rooms take the place of the offices, meeting rooms, circulation and toilets of the invented office (AMB-473).
  4: { field: 'Locaux_Enseignement_Primaire', rooms: [2, 5, 1, 6], flow: 720, permit: '2023-03-06' },
  5: { field: 'Locaux_Secondaire_Jour', rooms: [2, 4, 5, 7], flow: 470, permit: '2023-03-06' },
  7: { field: 'Locaux_Universite', rooms: [2, 4, 1, 7], flow: 740, permit: '2026-07-06' }
}
/** With what a study would have found. */
const offices = () => syntheticRsee({ buildings: [{ usage: 3, exact: true }], full: true })
/** A building of one use, with its zone in one group or in several alike. */
export function roomsFile(usage, groups = 1, permit = kinds[usage]?.permit) {
  const [group] = offices().match(/<Groupe>.*?<\/Groupe>/s),
    several = change(offices(), [group, group.repeat(groups)])
  if (usage === 3) return several
  const { field, rooms, flow } = kinds[usage]
  return change(
    several.replace(/<Locaux_Bureau>(\d)<\/Locaux_Bureau>/g, (_, office) => `<${field}>${rooms[office]}</${field}>`).replaceAll('<Qv_occ_BBIO>400<', `<Qv_occ_BBIO>${flow}<`),
    ['<Usage>3<', `<Usage>${usage}<`], ['</Simu>', `<Date_depot_PC>${permit}</Date_depot_PC></Simu>`]
  )
}
