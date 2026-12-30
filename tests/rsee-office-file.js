// A study file of an invented office with its equipment: a balanced unit with a clock, extraction for the toilets and windows for fresh air.
import { syntheticRsee } from './rsee-fixture.js'

const leaves = values => Object.entries(values).map(([name, value]) => `<${name}>${value}</${name}>`).join('')
const outlet = values => `<Bouche_Conduit>${leaves({ Cdep: 1, Classe_Etancheite: 1, Ratfuitevc: 0.75, Type_Regul_Non_Res: 0, Cndbnr_Value: 1, ...values })}</Bouche_Conduit>`
const outlets = '<Bouche_Conduit_Collection>' +
  outlet({ Index: 1, Type_Bouche_Conduit: 0, A_cond_rep: 20, R_rep: 0.6, Qv_rep_occ: 400, Qv_rep_inocc: 0, Type_Regul_Non_Res: 2, Cndbnr_Value: 0.8, Qspec_rep_rafnoc: 800, Id_Systeme_Mecanique: 1 }) +
  outlet({ Index: 2, Type_Bouche_Conduit: 1, A_cond_souf: 20, R_souf: 0.6, Qv_souf_occ: 400, Qv_souf_inocc: 0, Type_Regul_Non_Res: 2, Cndbnr_Value: 0.8, Qspec_souf_rafnoc: 800, Id_Systeme_Mecanique: 1 }) +
  outlet({ Index: 3, Type_Bouche_Conduit: 0, Cdep: 0, Classe_Etancheite: 3, R_rep: 0.6, Qv_rep_occ: 30, Qv_rep_inocc: 30, Id_Systeme_Mecanique: 2 }) + '</Bouche_Conduit_Collection>'
const systems = '<Ventilation_Mecanique>' + leaves({ Index: 1, Type_Ventilation_Mecanique: 1, Type_Echangeur: 1, Certificat_Efficacite_Echangeur: 1, Epsilon: 0.8, P_elec_ech: 10, Is_ByPass: 1,
  T_ext_bp_hiver: 14, T_int_bp_hiver: 24, T_ext_bp_ete: 12, T_int_bp_ete: 22, Type_Humidification_Ete: 2, Theta_i_base: 24, Is_Prechaud: 1, Pvent_souf_occ: 100, Pvent_souf_inocc: 0, Pvent_rep_occ: 90, Pvent_rep_inocc: 0,
  Is_Rafnoc: 2, Param_Rafnoc_MiSaison: '22 6 24 22 5 15', Param_Rafnoc_Ete: '21 8 23 20 2 12', Pvent_rafnoc_souf: 200, Pvent_rafnoc_rep: 180 }) + '</Ventilation_Mecanique><Ventilation_Mecanique>' +
  leaves({ Index: 2, Type_Ventilation_Mecanique: 0, Pvent_rep_occ: 12, Pvent_rep_inocc: 11 }) + '</Ventilation_Mecanique>'

/** Replaces texts that have to be there. */
export const change = (text, ...pairs) => pairs.reduce((now, [from, to]) => {
  if (!now.includes(from)) throw new Error('Not in the file: ' + from)
  return now.replace(from, to)
}, text)
const office = own => change(syntheticRsee({ buildings: [{ usage: 3, exact: true }], ...own }),
  ['<Ventilation_Mecanique><Index>1</Index></Ventilation_Mecanique>', systems],
  ['<Type_Inertie_Sequentielle>3<', '<Ams_surf>2</Ams_surf><Cms_surf>0</Cms_surf><Type_Inertie_Annuelle>0</Type_Inertie_Annuelle><Ama_surf>1</Ama_surf><Cma_surf>300</Cma_surf><Type_Inertie_Sequentielle>3<'],
  ['</Eclairage_Collection>', '</Eclairage_Collection><Aeration_Collection><Aeration><Qv_occ>50</Qv_occ><Qv_inocc>0</Qv_inocc></Aeration></Aeration_Collection>' + outlets])
export const officeFile = office()
/** The same offices with cooling, a date and windows that open by themselves, and with what their study found. */
export const cooledOffice = change(office({ full: { O_NbDegresHeures: 300, O_NbDegresHeures_max: 1150 } }),
  ['<Is_Climatise>0<', '<Is_Climatise>1<'],
  ['</Simu>', '<Date_depot_PC>2025-02-01</Date_depot_PC></Simu>'],
  ['<Has_Gestion_Auto_Ouverture>0<', '<Param_OuvBaie_Ete>0 0 0 0 0 0</Param_OuvBaie_Ete><Has_Gestion_Auto_Ouverture>1<'])

const heater = values => `<Emetteur>${leaves({ Is_emetteur_chaud: 1, Typologie_Emetteur_Chaud: 2, Classe_Variation_Spatiale_Chaud: 4, Statut_Variation_Temporelle_Chaud: 2, Couple_Regulateur_Emetteur_Chaud: 1, Rat_s_ch: 1, Rat_t_ch: 1, ...values })}` +
  '<Distribution_Groupe_Chaud><Id_Dist_1re>3</Id_Dist_1re></Distribution_Groupe_Chaud></Emetteur>'
/** The same offices with electric heaters and a store for bicycles, and a unit that only moves air. All of their energy can be calculated. */
export const electricOffice = change(office(),
  ['<Type_Humidification_Ete>2<', '<Type_Humidification_Ete>0<'], ['<Is_Prechaud>1<', '<Is_Prechaud>0<'], ['<Is_Rafnoc>2<', '<Is_Rafnoc>0<'],
  ['<Emetteur_Collection><Emetteur><Index>1</Index><Name>MARKER-emitter</Name></Emetteur>', `<Type_Pgrm_Ch>2</Type_Pgrm_Ch><Emetteur_Collection>${heater({ Rat_s_ch: 0.4 })}${heater({ Rat_s_ch: 0.6 })}`],
  ['<Generation_Collection>', '<Generation_Collection><Generation><Index>5</Index><Generateur_Collection><Generateur_Effet_Joule><Rdim>3</Rdim><Pmax>2</Pmax><Id_Fou_Gen>1</Id_Fou_Gen></Generateur_Effet_Joule></Generateur_Collection></Generation>'],
  ['<Batiment_Collection>',
    '<Distribution_Intergroupe_Chaud_Collection><Distribution_Intergroupe_Chaud><Index>3</Index><Id_Gen>5</Id_Gen></Distribution_Intergroupe_Chaud></Distribution_Intergroupe_Chaud_Collection>' +
    `<Parking_Collection><Parking>${leaves({ Net: 1, Npl: 6, Type_Parking: 0, Type_Usage: 1, IsParamEclHdDefaut: 0, Type_PlagDse: 0, PlagDse: '0 23', Type_PlagDwe: 0, PlagDwe: '0 23', Ex: 1, IsParamEclPuisDefaut: 0, Pec_ins: 0.05, Vent: 0 })}</Parking></Parking_Collection>` +
    '<Batiment_Collection>'])
