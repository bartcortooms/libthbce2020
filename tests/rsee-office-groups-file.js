// Study files of offices or higher education in groups that share a ventilation unit, heaters and a tank. All are invented.
import { airGeneration, airPipes, change, electricOffice, indoorUnit, officeFile } from './rsee-office-file.js'

const numbers = /<(SU|V|Ak|Ab|Ll|Qv_occ|A_cond_rep|A_cond_souf|Qv_rep_occ|Qv_souf_occ|Qv_rep_inocc|Qspec_rep_rafnoc|Qspec_souf_rafnoc|Qv_occ_BBIO|Qv_inocc_BBIO)>([\d.]+)</g
const partOf = (text, share) => text.replace(numbers, (_, name, value) => `<${name}>${share * value}<`)
export const [group] = officeFile.match(/<Groupe>.*?<\/Groupe>/s), [toilets] = group.match(/<Bouche_Conduit>(?:(?!<\/Bouche_Conduit>).)*<Id_Systeme_Mecanique>2<.*?<\/Bouche_Conduit>/s)
/** The offices of the file with one balanced unit alone, cut into groups of these shares. The fans stay those of the whole. */
export const cutOf = (file, own, shares) => file.replace(own, () => shares.map(share => partOf(own.replace(toilets, ''), share)).join(''))
export const cut = (...shares) => cutOf(officeFile, group, shares)
/** The same with the fan of the toilets for all groups, and air inlets of 600 m³/h in all (AMB-585 and AMB-586). */
export const aired = (text, ...shares) => {
  let place = 0
  return text.replace(/<Bouche_Conduit_Collection>/g, () => `<Entree_Air_Collection>${[0.5, 0.25].map((part, i) => `<Entree_Air><Index>${i + 1}</Index><Type_entree_air>0</Type_entree_air><Module>${part * 800 * shares[place]}</Module><R_f>1</R_f></Entree_Air>`).join('')}</Entree_Air_Collection><Bouche_Conduit_Collection>${partOf(toilets, shares[place++])}`)
}
/** The same as a building for higher education: classrooms, a meeting room, circulation and toilets. */
export const taught = text => change(text.replace(/<Locaux_Bureau>(\d)<\/Locaux_Bureau>/g, (_, office) => `<Locaux_Universite>${[0, 6, 1, 7][office]}</Locaux_Universite>`),
  ['<Usage>3<', '<Usage>7<'], ['</Simu>', '<Date_depot_PC>2026-07-06</Date_depot_PC></Simu>'])

/** The balanced unit cut into two alike ones, 1 and 3, each with half of the outlets, the ducts and the power (AMB-573). */
export const twoUnits = text => {
  const half = part => part.replace(/<(A_cond_rep|A_cond_souf|Qv_rep_occ|Qv_souf_occ|Qspec_rep_rafnoc|Qspec_souf_rafnoc|P_elec_ech|Pvent_\w+)>([\d.]+)</g, (_, name, value) => `<${name}>${value / 2}<`)
  const both = (part, index) => half(part) + half(part).replace(`<${index}>1<`, `<${index}>3<`)
  return text.replace(/<Ventilation_Mecanique><Index>1<.*?<\/Ventilation_Mecanique>/gs, part => both(part, 'Index'))
    .replace(/<Bouche_Conduit>(?:(?!<\/Bouche_Conduit>).)*<\/Bouche_Conduit>/gs, part => part.includes('<Id_Systeme_Mecanique>1<') ? both(part, 'Id_Systeme_Mecanique') : part)
}

/** The balanced unit of a file as one that blows air from the rooms in again: at least 40 % of its air is fresh, and a tenth in empty hours (AMB-587). Types 3 and 4 also follow the need of the rooms (AMB-595). */
export const recirculating = (text, type = 2) => change(text.replaceAll('<Type_Ventilation_Mecanique>1<', `<Type_Regulation>1</Type_Regulation><T_ENC>12</T_ENC><T_ENF>18</T_ENF><Delta_Theta_i_1>1</Delta_Theta_i_1><Delta_Theta_i_2>2</Delta_Theta_i_2><Type_Ventilation_Mecanique>${type}<`)
  .replace(/<Pvent_(souf|rep)_occ>([\d.]+)<\/Pvent_\1_occ>/g, (own, side, value) => own + leaves({ [`Pvent_${side}_CH`]: value, [`Pvent_${side}_ZN_occ`]: value * 0.3, [`Pvent_${side}_ZN_inocc`]: value / 10 }))
  .replace(/<Qv_(souf|rep)_occ>([\d.]+)<\/Qv_\1_occ>/g, (own, side, value) => own + leaves({ [`Qv_${side}_CH`]: value, [`Qv_${side}_ZN_occ`]: value * 0.4, [`Qv_${side}_ZN_inocc`]: value / 10 })))

/** Electric offices with a tank, in groups of these shares. One tap has its pipes in the rooms, the other has some outside. */
const leaves = values => Object.entries(values).map(([name, value]) => `<${name}>${value}</${name}>`).join('')
const taps = (share, area) => '<Emetteur_ECS_Collection>' + [0.4, 0.6].map(part => `<Emetteur_ECS>${leaves({ Rat_em_e: part, nu_gr_em_e: part * area, part_em_e_mitigeur_thermo: 1, app_ecs: 1 })}<Distribution_Groupe_ECS>` +
  leaves({ nb_dist_2nd_e: 2, delta_lvc: 0, l_vc_2nd_e: 3 * share, l_hvc_2nd_e: part === 0.6 ? share : 0, d_int_2nd_e: 14, Id_Dist_Primaire: 7, Id_Et: 0 }) + '</Distribution_Groupe_ECS></Emetteur_ECS>').join('') + '</Emetteur_ECS_Collection>'
const tank = `<Generation><Index>8</Index><Pos_Gen>1</Pos_Gen><Production_Stockage_ECS_Collection><Production_Stockage>${leaves({ Type_prod_stockage: 0, nb_assembl: 1, V_tot: 100, UA_S: 0.9, Valeur_Certifiee_Justifiee_Defaut: 1, Theta_Cons: 55, Theta_Max: 65,
  type_gest_th_base: 0, Statut_Delta_Theta_Base: 1, Delta_Theta_base: 5, z_reg_base: 1 })}<Source_Ballon_Base_Collection><Source_Ballon_Base_Effet_Joule><Rdim>1</Rdim><Pmax>2</Pmax></Source_Ballon_Base_Effet_Joule></Source_Ballon_Base_Collection></Production_Stockage></Production_Stockage_ECS_Collection></Generation>`
const branch = '<Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_ECS><Index>7</Index><Type_Reseau_Intergroupe_ECS>0</Type_Reseau_Intergroupe_ECS><Id_Gen>8</Id_Gen></Distribution_Intergroupe_ECS></Distribution_Intergroupe_ECS_Collection>'
const [electric] = electricOffice.match(/<Groupe>.*?<\/Groupe>/s)
export const floorArea = Number(electric.match(/<SU>([\d.]+)</)[1])
export const equipped = (...shares) => {
  let place = 0
  return change(cutOf(electricOffice, electric, shares), ['<Generation_Collection>', '<Generation_Collection>' + tank], ['<Batiment_Collection>', branch + '<Batiment_Collection>'])
    .replaceAll('<Eclairage_Collection>', () => taps(shares[place], shares[place++] * floorArea) + '<Eclairage_Collection>')
}

/** The same, where the last group is cooled by indoor units on 38 % of its floor and has the common electric heaters on 60 %. */
export const withUnits = (...pairs) => {
  const file = change(equipped(0.25, 0.75), ['<Generation_Collection>', '<Generation_Collection>' + airGeneration], ...airPipes), at = file.lastIndexOf('<Groupe>')
  return change(file.slice(0, at) + change(file.slice(at).replace(/<Emetteur>(?:(?!<\/Emetteur>).)*<\/Emetteur>/s, indoorUnit(0.38)), ['<Is_Climatise>0<', '<Is_Climatise>1<'], ['<Type_Pgrm_Ch>2</Type_Pgrm_Ch>', '<Type_Pgrm_Ch>2</Type_Pgrm_Ch><Type_Pgrm_Fr>2</Type_Pgrm_Fr>']), ...pairs)
}
