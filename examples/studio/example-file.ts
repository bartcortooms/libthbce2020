// The example study: a house of the page written as a study file, with an installation that is described here in the
// fields of that format. All of it is invented. It opens like the file of a visitor, and has nothing to ask or to report.
import { declare, exampleStudy } from './model.ts'
import { writeStudy } from './rsee.ts'

const leaves = (record: Record<string, string | number>) =>
  Object.entries(record)
    .map(([name, value]) => `<${name}>${value}</${name}>`)
    .join('')
/** A table of the format: rows of water temperatures, columns of air temperatures, 0 where nothing is given. */
const table = (rows: number, columns: number, cells: Record<string, number>) =>
  Array.from({ length: rows }, (_, i) =>
    Array.from({ length: columns }, (_, j) => cells[`${i}/${j}`] ?? 0).join(' ')
  ).join(' ;')

/** Humidity-controlled extraction by one mouth, and its fan. */
const mouth = leaves({
  Index: 1,
  Type_Bouche_Conduit: 0,
  Cdep: 2,
  valeur_surface_conduit_rep: 1,
  A_cond_rep: 6,
  A_cond_souf: 0,
  Cdep_Value: 1.1,
  Classe_Etancheite: 3,
  Ratfuitevc: 0.5,
  Qv_rep_pointe: 135,
  Qv_rep_base: 60,
  Qv_souf_pointe: 0,
  Qv_souf_base: 0
})
const fan = leaves({
  Index: 1,
  Type_Ventilation_Mecanique: 0,
  Pvent_base_rep: 10,
  Pvent_pointe_rep: 20,
  Dugd: 0
})
const taps = `<Emetteur_ECS>${leaves({
  Index: 1,
  app_ecs: 2,
  Rat_em_e: 1,
  part_em_e_melangeurs: 0,
  part_em_e_mitigeur_thermo: 1,
  part_em_e_temporisateur: 0
})}<Distribution_Groupe_ECS>${leaves({
  Index: 1,
  delta_lvc: 1,
  l_vc_2nd_e: 8,
  l_hvc_2nd_e: 0,
  nb_dist_2nd_e: 1,
  d_int_2nd_e: 12
})}</Distribution_Groupe_ECS></Emetteur_ECS>`
/** Radiators for the whole house, on water at 45 °C. */
const radiators = `<Emetteur>${leaves({
  Index: 1,
  Is_emetteur_chaud: 1,
  Is_emetteur_froid: 0,
  Per_dos: 0,
  Carac_Haut_Plafond: 0,
  Typologie_Emetteur_Chaud: 2,
  Classe_Variation_Spatiale_Chaud: 5,
  Statut_Variation_Temporelle_Chaud: 0,
  Delta_Temp_vt_ch: 0.4,
  detection_presence: 0,
  Rat_s_ch: 1,
  Rat_t_ch: 1
})}<Distribution_Groupe_Chaud>${leaves({
  Type_2nd: 1,
  Lvc: 40,
  Lhvc: 0,
  Q2nd_Resid: 0,
  Id_Et: 0,
  Id_Dist_1re: 1,
  Gest_2nd_Ch: 3,
  Mode_Reg_Debit_Ch: 3,
  Theta_Dep_Dim_Ch: 45,
  Delta_Theta_Em_Dim_Ch: 5,
  Qnom_Ch: 0.5,
  Umoyen_Vc_Ch: 0.3,
  Umoyen_Hvc_Ch: 0,
  Gest_Circ_2nd_Ch: 3,
  Pcirculateur_Ch: 25
})}</Distribution_Groupe_Chaud></Emetteur>`
/** One heat pump on outdoor air for the radiators and the tank. */
const pump = leaves({
  Index: 1,
  Rdim: 1,
  Id_Source_Amont: 1,
  Idpriorite_Ch: 1,
  Sys_Thermo_ds: 1,
  Statut_Donnee_Ch: 1,
  Theta_Aval_Air_Eau_Ch: 2,
  Theta_Amont_Air_Eau_Ch: 2,
  Performance_Ch: table(5, 5, { '1/1': 2.8, '1/3': 4.4, '2/1': 2.3, '2/3': 3.5 }),
  Pabs_Ch: table(5, 5, { '1/1': 1.6, '1/3': 1.1, '2/1': 1.9, '2/3': 1.3 }),
  COR_Ch: table(5, 5, { '1/1': 1, '1/3': 1, '2/1': 1, '2/3': 1 }),
  Lim_Theta_Ch: 0,
  Statut_Donnee_Ecs: 1,
  Theta_Aval_Air_Eau_Ecs: 1,
  Theta_Amont_Air_Eau_Ecs: 1,
  Performance_Ecs: table(7, 5, { '4/2': 2.9 }),
  Pabs_Ecs: table(7, 5, { '4/2': 1.2 }),
  COR_Ecs: table(7, 5, { '4/2': 1 }),
  Lim_Theta_Ecs: 0,
  Statut_Fonct_Part_Ch: 1,
  Fonctionnement_Compresseur_Ch: 1,
  Statut_Fonctionnement_Continu_Ch: 2,
  Statut_Taux_Ch: 0,
  Taux_Ch: 0.015,
  Typo_Emetteur_Ch: 2
})
const tank = leaves({
  Index: 1,
  Type_prod_stockage: 0,
  Id_Fou_Sto: 3,
  nb_assembl: 1,
  V_tot: 190,
  UA_S: 1.6,
  Valeur_Certifiee_Justifiee_Defaut: 0,
  Theta_Cons: 55,
  Theta_Max: 90,
  type_gest_th_base: 0,
  Statut_Delta_Theta_Base: 1,
  Delta_Theta_base: 3,
  hech_base: 0,
  z_reg_base: 1
})
const generation =
  '<Generation_Collection><Generation>' +
  leaves({ Index: 1, Id_Bat: 1, Pos_Gen: 1, Type_Priorite: 2, Idraccord_Reseau_Gen: 0, Type_Gestion_Chaud_Gen: 2 }) +
  `<Production_Stockage_ECS_Collection><Production_Stockage>${tank}<Source_Ballon_Base_Collection>` +
  `<Source_Ballon_Base_Thermodynamique_Elec_DoubleService>${pump}</Source_Ballon_Base_Thermodynamique_Elec_DoubleService>` +
  '</Source_Ballon_Base_Collection></Production_Stockage></Production_Stockage_ECS_Collection>' +
  `<Source_Amont_Collection><Source_Amont>${leaves({ Index: 1, Id_Fl_Amont: 2, Source_Amont_Air: 1 })}</Source_Amont></Source_Amont_Collection>` +
  '</Generation></Generation_Collection><Distribution_Intergroupe_Chaud_Collection><Distribution_Intergroupe_Chaud>' +
  leaves({ Index: 1, Type_Prim: 0, Lvc_Prim: 0, Lhvc_Prim: 0, Pcirc_Prim_Ch: 0, Id_Gen: 1 }) +
  '</Distribution_Intergroupe_Chaud></Distribution_Intergroupe_Chaud_Collection>'

/** The text of the example study, without its results. */
export function exampleFile() {
  let { xml } = writeStudy(declare(exampleStudy))
  const put = (before: string, text: string) => {
    if (!xml.includes(before)) throw new Error('The example study has no ' + before)
    xml = xml.replace(before, text + before)
  }
  xml = xml.replace(/<!--[\s\S]*?-->\s*/, '')
  put('<Batiment_Collection>', generation)
  put(
    '</Groupe>',
    `<Emetteur_Collection>${radiators}</Emetteur_Collection><Bouche_Conduit_Collection><Bouche_Conduit>${mouth}</Bouche_Conduit></Bouche_Conduit_Collection>` +
      `<Emetteur_ECS_Collection>${taps}</Emetteur_ECS_Collection>`
  )
  put('</Inertie>', leaves({ Type_Inertie_Sequentielle: 3, Ams_surf: 2, Type_Inertie_Annuelle: 1, Ama_surf: 2 }))
  put(
    '</Zone>',
    `<Ventilation_Mecanique_Collection><Ventilation_Mecanique>${fan}</Ventilation_Mecanique></Ventilation_Mecanique_Collection>`
  )
  put('</Simu>', leaves({ Date_depot_PC: '2025-03-01' }))
  put('<Categorie_CE>', leaves({ Type_Pgrm_Ch: 2 }))
  return xml
}
