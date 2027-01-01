// Study files of buildings without homes: teaching, sports halls, canteens, restaurants, shops, libraries, crèches, changing rooms, hotels and health establishments by day, airports, industry, and offices in several groups. All are invented.
// Those of sports halls, canteens, restaurants and shops follow from the published format alone (AMB-504, AMB-505, AMB-663, AMB-665, AMB-667, AMB-669 and AMB-671): we have seen no real one.
import { syntheticRsee } from './rsee-fixture.js'
import { change, officeFile } from './rsee-office-file.js'

const kinds = {
  // The rooms take the place of the offices, meeting rooms, circulation and toilets of the invented office (AMB-473).
  4: { field: 'Locaux_Enseignement_Primaire', rooms: [2, 5, 1, 6], flow: 720, permit: '2023-03-06' },
  5: { field: 'Locaux_Secondaire_Jour', rooms: [2, 4, 5, 7], flow: 470, permit: '2023-03-06' },
  7: { field: 'Locaux_Universite', rooms: [2, 4, 1, 7], flow: 740, permit: '2026-07-06' },
  // The hall has half of the floor. The first window lights it, and the others the other rooms.
  25: { field: 'Locaux_Gymnase_municipal_scolaire', rooms: [1, 4, 0, 3], flow: 300, permit: '2026-07-06' },
  26: { field: 'Locaux_Restaurant_1_Repas_5_7', rooms: [0, 1, 2, 2], flow: 800, permit: '2026-07-06' },
  27: { field: 'Locaux_Restaurant_3_Repas_jour_5_7', rooms: [0, 1, 2, 2], flow: 800, permit: '2026-07-06' },
  13: { field: 'Locaux_Restauration_Continue', rooms: [0, 1, 2, 2], flow: 1000, permit: '2026-07-06' },
  14: { field: 'Locaux_Restaurant_1_Repas_5_7', rooms: [0, 1, 2, 2], flow: 1000, permit: '2026-07-06' },
  15: { field: 'Locaux_Restaurant_2_Repas_jour_7_7', rooms: [0, 1, 2, 2], flow: 1000, permit: '2026-07-06' },
  16: { field: 'Locaux_Restaurant_2_Repas_jour_6_7', rooms: [0, 1, 2, 2], flow: 1000, permit: '2026-07-06' },
  // A large sales area, a small one, the reception and the toilets. The first window lights the large one.
  17: { field: 'Locaux_Commerce_Magazin_ZI', rooms: [2, 3, 4, 0], flow: 370, permit: '2026-07-06' },
  // The reading room has half of the floor, and so have the playroom and the showers.
  6: { field: 'Locaux_Mediatheque', rooms: [5, 4, 0, 2], flow: 560, permit: '2026-07-06' },
  12: { field: 'Locaux_Creche_Garderie_Pouponieres', rooms: [3, 4, 1, 5], flow: 470, empty: 75, permit: '2026-07-06' },
  10: { field: 'Locaux_Hotel_1_ou_2etoiles_Jour', rooms: [3, 3, 1, 2], flow: 800, permit: '2026-07-06' },
  11: { field: 'Locaux_Hotel_3_ou_4etoiles_Jour', rooms: [4, 5, 1, 2], flow: 700, permit: '2026-07-06' },
  21: { field: 'Locaux_Hopital_partie_jour', rooms: [6, 5, 3, 2], flow: 450, permit: '2026-07-06' },
  22: { field: 'Locaux_Transport_Aerogare', rooms: [0, 5, 1, 4], flow: 400, permit: '2026-07-06' },
  // The production hall, which the first window lights, showers, circulation and toilets.
  23: { field: 'Locaux_Industrie_3_8', rooms: [1, 4, 2, 3], flow: 310, permit: '2026-07-06' },
  24: { field: 'Locaux_Industrie_8h_18', rooms: [1, 4, 2, 3], flow: 310, permit: '2026-07-06' },
  // Bedrooms, circulation and toilets.
  8: { field: 'Locaux_Hotel_1etoile_Nuit', rooms: [1, 1, 0, 2], flow: 300, empty: 300, permit: '2026-07-06' },
  9: { field: 'Locaux_Hotel_4etoile_Nuit', rooms: [1, 1, 0, 2], flow: 200, empty: 220, permit: '2026-07-06' },
  19: { field: 'Locaux_Residence_Medicalisee', rooms: [2, 5, 1, 3], flow: 450, empty: 450, permit: '2026-07-06' },
  20: { field: 'Locaux_Hopital_partie_nuit', rooms: [0, 4, 3, 2], flow: 450, empty: 450, permit: '2026-07-06' },
  18: { field: 'Locaux_Vestiaires', rooms: [0, 1, 2, 1], flow: 670, empty: 670, permit: '2026-07-06' },
  28: { field: 'Locaux_Gymnase_salle_de_sport_prive', rooms: [1, 4, 0, 3], flow: 300, permit: '2026-07-06' }
}
/** With what a study would have found. */
const offices = () => syntheticRsee({ buildings: [{ usage: 3, exact: true }], full: true })
/** Offices as a building of another use. */
function asUse(file, usage) {
  const { field, rooms, flow, empty = 60 } = kinds[usage]
  const written = change(file.replace(/<Locaux_Bureau>(\d)<\/Locaux_Bureau>/g, (_, office) => `<${field}>${rooms[office]}</${field}>`).replaceAll('<Qv_occ_BBIO>400<', `<Qv_occ_BBIO>${flow}<`).replaceAll('<Qv_inocc_BBIO>60<', `<Qv_inocc_BBIO>${empty}<`), ['<Usage>3<', `<Usage>${usage}<`])
  // Each group has a hall of its own.
  return [17, 23, 24, 25, 28].includes(usage) ? written.replace(/<Groupe>.*?<\/Groupe>/gs, own => change(own, ['<Type_volume>1</Type_volume><Type_Baie>2<', '<Type_volume>0</Type_volume><Type_Baie>0<'])) : written
}
/** Offices, with whatever equipment, as a building of another use with a permit of this date. */
export const usedAs = (file, usage, permit = kinds[usage].permit) => change(asUse(file, usage), ['</Simu>', `<Date_depot_PC>${permit}</Date_depot_PC></Simu>`])
/** A building of one use without its equipment, with its zone in one group or in several alike. */
export function roomsFile(usage, groups = 1, permit = kinds[usage]?.permit) {
  const [group] = offices().match(/<Groupe>.*?<\/Groupe>/s),
    several = change(offices(), [group, group.repeat(groups)])
  if (usage === 3) return several
  return usedAs(several, usage, permit)
}

const [office] = officeFile.match(/<Groupe>.*?<\/Groupe>/s), [toilets] = office.match(/<Bouche_Conduit>(?:(?!<\/Bouche_Conduit>).)*<Id_Systeme_Mecanique>2<.*?<\/Bouche_Conduit>/s)
const divided = /<(SU|V|Ak|Ab|Ll|Qv_occ|A_cond_rep|A_cond_souf|Qv_rep_occ|Qv_souf_occ|Qspec_rep_rafnoc|Qspec_souf_rafnoc|Qv_occ_BBIO|Qv_inocc_BBIO)>([\d.]+)</g
/**
 * Offices (3), a school (4 and 5) or higher education (7) of 100 m² with the equipment for their DH: one balanced unit for groups of these shares. Each group has more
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
/** One building with the zones of several files, in this order. The rest of the file is that of the first. */
export function besideEachOther(first, ...others) {
  const zones = others.map((xml, i) => change(xml.match(/<Zone>.*?<\/Zone>/s)[0], ['<Zone><Index>1<', `<Zone><Index>${i + 2}<`]))
  return change(first, ['</Zone_Collection>', () => zones.join('') + '</Zone_Collection>'])
}
