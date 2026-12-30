// Study files of buildings without homes of which only the Bbio is calculated: teaching, sports halls, canteens, and offices in several groups. All are invented.
// Those of sports halls and canteens follow from the published format alone (AMB-504 and AMB-505): we have seen no real one.
import { syntheticRsee } from './rsee-fixture.js'
import { change } from './rsee-office-file.js'

const kinds = {
  // The rooms take the place of the offices, meeting rooms, circulation and toilets of the invented office (AMB-473).
  4: { field: 'Locaux_Enseignement_Primaire', rooms: [2, 5, 1, 6], flow: 720, permit: '2023-03-06' },
  5: { field: 'Locaux_Secondaire_Jour', rooms: [2, 4, 5, 7], flow: 470, permit: '2023-03-06' },
  7: { field: 'Locaux_Universite', rooms: [2, 4, 1, 7], flow: 740, permit: '2026-07-06' },
  // The hall has half of the floor. The first window lights it, and the others the other rooms.
  25: { field: 'Locaux_Gymnase_municipal_scolaire', rooms: [1, 4, 0, 3], flow: 300, permit: '2026-07-06' },
  26: { field: 'Locaux_Restaurant_1_Repas_5_7', rooms: [0, 1, 2, 2], flow: 800, permit: '2026-07-06' },
  27: { field: 'Locaux_Restaurant_3_Repas_jour_5_7', rooms: [0, 1, 2, 2], flow: 800, permit: '2026-07-06' }
}
/** With what a study would have found. */
const offices = () => syntheticRsee({ buildings: [{ usage: 3, exact: true }], full: true })
/** A building of one use, with its zone in one group or in several alike. */
export function roomsFile(usage, groups = 1, permit = kinds[usage]?.permit) {
  const [group] = offices().match(/<Groupe>.*?<\/Groupe>/s),
    several = change(offices(), [group, group.repeat(groups)])
  if (usage === 3) return several
  const { field, rooms, flow } = kinds[usage]
  const written = change(
    several.replace(/<Locaux_Bureau>(\d)<\/Locaux_Bureau>/g, (_, office) => `<${field}>${rooms[office]}</${field}>`).replaceAll('<Qv_occ_BBIO>400<', `<Qv_occ_BBIO>${flow}<`),
    ['<Usage>3<', `<Usage>${usage}<`], ['</Simu>', `<Date_depot_PC>${permit}</Date_depot_PC></Simu>`]
  )
  // Each group has a hall of its own.
  return usage === 25 ? written.replace(/<Groupe>.*?<\/Groupe>/gs, own => change(own, ['<Type_volume>1</Type_volume><Type_Baie>2<', '<Type_volume>0</Type_volume><Type_Baie>0<'])) : written
}
/** One building with the zones of several files, in this order. The rest of the file is that of the first. */
export function besideEachOther(first, ...others) {
  const zones = others.map((xml, i) => change(xml.match(/<Zone>.*?<\/Zone>/s)[0], ['<Zone><Index>1<', `<Zone><Index>${i + 2}<`]))
  return change(first, ['</Zone_Collection>', () => zones.join('') + '</Zone_Collection>'])
}
