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

const machine = '<Generateur_Thermodynamique_Elec_NonReversible><Rdim>2</Rdim><Id_FouGen_Mod>1</Id_FouGen_Mod><Sys_Thermo_Ch>2</Sys_Thermo_Ch><Id_Source_Amont>1</Id_Source_Amont><Statut_Donnee>1</Statut_Donnee>' +
  '<Theta_Aval_Air_Exterieur_Air_Recycle>1</Theta_Aval_Air_Exterieur_Air_Recycle><Theta_Amont_Air_Exterieur_Air_Recycle>1</Theta_Amont_Air_Exterieur_Air_Recycle>' +
  ['Performance', 'Pabs', 'COR'].map((name, i) => `<${name}>0 0 0 0 0 ;0 0 0 0 0 ;0 0 0 0 0 ;0 0 0 ${[4, 1.5, 1][i]} 0 ;0 0 0 0 0</${name}>`).join('') +
  '<Valeur_Declaree_Defaut>1</Valeur_Declaree_Defaut><Fonctionnement_Compresseur>1</Fonctionnement_Compresseur><Statut_Fonctionnement_Continu>2</Statut_Fonctionnement_Continu><Statut_Taux>2</Statut_Taux><Typo_Emetteur>4</Typo_Emetteur></Generateur_Thermodynamique_Elec_NonReversible>'
const airUnit = '<Typologie_Emetteur_Chaud>1</Typologie_Emetteur_Chaud><Classe_Variation_Spatiale_Chaud>5</Classe_Variation_Spatiale_Chaud>', wallHeater = '<Typologie_Emetteur_Chaud>2</Typologie_Emetteur_Chaud><Classe_Variation_Spatiale_Chaud>4</Classe_Variation_Spatiale_Chaud>'
const fan = watts => `<Gest_vcv>3</Gest_vcv><P_VCV_gv>${watts}</P_VCV_gv><P_VCV_mv>${watts / 2}</P_VCV_mv><P_VCV_pv>${watts / 4}</P_VCV_pv>`
/** They are warmed by machines that blow warm air. */
export const machineOffice = (...pairs) => change(electricOffice, ['<Generateur_Effet_Joule><Rdim>3</Rdim><Pmax>2</Pmax><Id_Fou_Gen>1</Id_Fou_Gen></Generateur_Effet_Joule>', machine],
  ['<Index>5</Index>', '<Index>5</Index><Type_Gestion_Chaud_Gen>2</Type_Gestion_Chaud_Gen><Source_Amont_Collection><Source_Amont><Index>1</Index><Id_Fl_Amont>2</Id_Fl_Amont><Source_Amont_Air>1</Source_Amont_Air></Source_Amont></Source_Amont_Collection>'],
  [wallHeater, airUnit + fan(400)], [wallHeater, airUnit + fan(200)], ...pairs)

const water = { Type_2nd: 1, Lvc: 0, Lhvc: 0, Q2nd_Resid: 0.2, Gest_2nd_Ch: 1, Mode_Reg_Debit_Ch: 3, Theta_Dep_Dim_Ch: 60, Theta_Ret_Dim_Ch: 0, Delta_Theta_Em_Dim_Ch: 10, Umoyen_Vc_Ch: 0, Umoyen_Hvc_Ch: 0, Gest_Circ_2nd_Ch: 2 }
const electricity = '<Generateur_Effet_Joule><Rdim>3</Rdim><Pmax>2</Pmax><Id_Fou_Gen>1</Id_Fou_Gen></Generateur_Effet_Joule>'
const substation = `<Generateur_Reseau_Fourniture>${leaves({ Rdim: 1, Reseau: 0, Id_Fou_Gen: 1, P_Ess: 60, Reseau_Chaleur: 0, Isolation_Du_Reseau: 2 })}</Generateur_Reseau_Fourniture>`
export const coil = `<Distribution_CTA_Chaud_Collection><Distribution_CTA_Chaud>${leaves({ ...water, Id_Gen: 5, Is_Prechaud: 1, Qnom_Ch: 1, Pcirculateur_Ch: 30 })}</Distribution_CTA_Chaud></Distribution_CTA_Chaud_Collection>`
const panel = leaves({ Nb_capteurs_PV: 20, Type_Techno_Capteur: 0, Valeur_Declaree_Defaut: 3, Pc: 300, Mu: 0.004, NOCT: 45, Type_Confinement: 0, Alpha: 0, Beta: 10, S: 1.7 })
const panels = `<PV_install_Collection><PV_install><Onduleur_PV_Collection><Onduleur_PV>${leaves({ Type_CourbeRend: 2, ValeurRefCourbe: '0.7 0.8 0.9 0.91 0.92 0.93 0.94', Valeur_Declaree_Defaut_Pac_Onduleur: 1, Pac_Onduleur: 5000 })}` +
  `<Capteur_PV_Collection><Capteur_PV>${panel}</Capteur_PV></Capteur_PV_Collection></Onduleur_PV></Onduleur_PV_Collection></PV_install></PV_install_Collection>`
const twoHeaters = /(<Emetteur>(?:(?!<\/Emetteur>).)*<\/Emetteur>)<Emetteur>(?:(?!<\/Emetteur>).)*<\/Emetteur>/s
/** They are on a heat network, with solar panels and warmed fresh air. */
export const networkOffice = (...pairs) => change(electricOffice.replace(twoHeaters, '$1'), [electricity, substation], ['<Index>5</Index>', '<Index>5</Index><Pos_Gen>1</Pos_Gen><Type_Gestion_Chaud_Gen>2</Type_Gestion_Chaud_Gen>'],
  ['<Id_Dist_1re>3</Id_Dist_1re>', `<Id_Dist_1re>3</Id_Dist_1re>${leaves({ ...water, Qnom_Ch: 2, Pcirculateur_Ch: 20 })}`],
  ['<Id_Gen>5</Id_Gen>', `<Id_Gen>5</Id_Gen>${leaves({ Type_Prim: 1, Lvc_Prim: 80, Lhvc_Prim: 0, Umoyen_Vc_Prim_Ch: 0.3, Umoyen_Hvc_Prim_Ch: 0, Gest_Circ_Prim_Ch: 2, Pcirc_Prim_Ch: 100 })}`],
  ['<Batiment_Collection><Batiment>', `<Batiment_Collection><Batiment><RatENR_rdch>0.7</RatENR_rdch>${panels}`],
  ['<Is_Prechaud>0<', `<T_ex_prechaud>14</T_ex_prechaud><T_cons_prechaud>18</T_cons_prechaud>${coil}<Is_Prechaud>1<`], ['<Is_Rafnoc>0<', '<Is_Rafnoc>4<'], ['<Type_Humidification_Ete>0<', '<Type_Humidification_Ete>2<'], ...pairs)

/** The same with boilers in place of the network: condensing for gas, or for pellets. */
export const boilerOffice = (own = {}, ...pairs) => networkOffice([substation, `<Generateur_Combustion>${leaves({ Rdim: 2, Generateur: 0, Ventilation: 1, Evac_Fumee: 0, Combustible_Gaz: 0, Id_Fou_Gen_1: 1, Theta_Fonc_Min: 30, Class_Chaud_Bois: 0,
  Pn_gen: 20, Valeur_Certifiee_Defaut_R_pn: 1, R_pn: 97, Pint: 6, Valeur_Certifiee_Defaut_R_Pint: 1, R_Pint: 108, Valeur_Mesuree_Defaut_Q_po_30: 1, Q_po_30: 60, Valeur_Mesuree_Defaut_Q_aux_nom: 1, Q_aux_nom: 50, Valeur_Mesuree_Defaut_Q_veille: 1, Q_veille: 5,
  Alim_Chaudiere_Bois: 0, Is_Cogeneration: 0, TypeCombustibleBois: 0, ...own })}</Generateur_Combustion>`], ...pairs)

const grid = (cells, rows = 7) => Array.from({ length: rows }, (_, row) => Array.from({ length: 5 }, (_, column) => cells[row + ',' + column] ?? 0).join(' ')).join(' ;'), table = (mode, cells) => ['Performance', 'Pabs', 'COR'].map((name, i) => `<${name}${mode}>${grid(Object.fromEntries(Object.entries(cells).map(([place, pair]) => [place, [...pair, 1][i]])), mode === '_Ecs' ? 7 : 5)}</${name}${mode}>`).join('')
const running = mode => leaves({ [`Statut_Fonct_Part${mode}`]: 1, [`Fonctionnement_Compresseur${mode}`]: 1, [`Statut_Fonctionnement_Continu${mode}`]: 2, [`Typo_Emetteur${mode}`]: 3, [`Lim_Theta${mode}`]: 0 })
const forAll = '<Source_Ballon_Base_Thermodynamique_Elec_TripleService>' + leaves({ Rdim: 1, Id_Source_Amont: 1, Sys_Thermo_ts: 1, Statut_Donnee_Ch: 1, Theta_Aval_Air_Eau_Ch: 1, Theta_Amont_Air_Eau_Ch: 1, Statut_Taux_Ch: 0, Taux_Ch: 0.01, Statut_Donnee_Fr: 1, Theta_Aval_Air_Eau_Fr: 2, Theta_Amont_Air_Eau_Fr: 1,
  Statut_Donnee_Ecs: 1, Theta_Aval_Air_Eau_Ecs: 1, Theta_Amont_Air_Eau_Ecs: 1, Lim_Theta_Ecs: 0 }) + running('_Ch') + running('_Fr') + table('_Ch', { '1,3': [4.5, 2] }) + table('_Fr', { '1,3': [3, 3], '3,3': [4.2, 2.5] }) + table('_Ecs', { '4,2': [3.5, 1] }) + '</Source_Ballon_Base_Thermodynamique_Elec_TripleService>'
const tankOfIt = '<Production_Stockage_ECS_Collection><Production_Stockage>' + leaves({ Id_Fou_Sto: 3, Type_prod_stockage: 1, nb_assembl: 1, V_tot: 150, UA_S: 1.2, Valeur_Certifiee_Justifiee_Defaut: 2, Theta_Cons: 55, Theta_Max: 85, Statut_faux: 1, f_aux: 0.4, type_gest_th_base: 0, Statut_Delta_Theta_Base: 2, hech_base: 0.2, z_reg_base: 1,
  type_gest_th_appoint: 0, Statut_Delta_Theta_Appoint: 2, hech_appoint: 0.6, z_appoint: 3, z_reg_appoint: 4 }) + `<Source_Ballon_Base_Collection>${forAll}</Source_Ballon_Base_Collection><Source_Ballon_Appoint_Collection><Source_Ballon_Appoint_Effet_Joule><Rdim>1</Rdim><Pmax>2</Pmax></Source_Ballon_Appoint_Effet_Joule></Source_Ballon_Appoint_Collection></Production_Stockage></Production_Stockage_ECS_Collection>`
const around = { Type_2nd: 1, Lvc: 12, Lhvc: 0 }
const floorOfIt = `<Emetteur>${leaves({ Is_emetteur_chaud: 1, Is_emetteur_froid: 1, Per_dos: 0.04, Typologie_Emetteur_Chaud: 3, Pem_conv_ch: 0.2, Classe_Variation_Spatiale_Chaud: 1, Statut_Variation_Temporelle_Chaud: 2, Couple_Regulateur_Emetteur_Chaud: 1, Rat_s_ch: 1, Rat_t_ch: 1,
  Typologie_Emetteur_Froid: 5, Classe_Variation_Spatiale_Froid: 1, Statut_Variation_Temporelle_Froid: 0, Delta_Temp_vt_fr: -0.6, Rat_s_fr: 1, Rat_t_fr: 1 })}` +
  `<Distribution_Groupe_Chaud>${leaves({ ...around, Id_Dist_1re: 3, Umoyen_Vc_Ch: 0.25, Gest_2nd_Ch: 1, Mode_Reg_Debit_Ch: 3, Q2nd_Resid: 0.1, Theta_Dep_Dim_Ch: 38, Delta_Theta_Em_Dim_Ch: 6, Qnom_Ch: 1.5, Gest_Circ_2nd_Ch: 2, Pcirculateur_Ch: 25 })}</Distribution_Groupe_Chaud>` +
  `<Distribution_Groupe_Froid>${leaves({ ...around, Id_Dist_1re: 4, Umoyen_Vc_Fr: 0.25, Gest_2nd_Fr: 1, Mode_Reg_Debit_Fr: 1, Theta_Dep_Dim_Fr: 18, Delta_Theta_Em_Dim_Fr: -5, Qnom_Fr: 1.4, Gest_Circ_2nd_Fr: 1, Pcirculateur_Fr: 22 })}</Distribution_Groupe_Froid></Emetteur>`
const tapsOfIt = `<Emetteur_ECS_Collection><Emetteur_ECS>${leaves({ Rat_em_e: 1, nu_gr_em_e: 90, part_em_e_mitigeur_thermo: 1, app_ecs: 1 })}<Distribution_Groupe_ECS>${leaves({ nb_dist_2nd_e: 1, delta_lvc: 1, l_hvc_2nd_e: 0, d_int_2nd_e: 12, Id_Dist_Primaire: 7 })}</Distribution_Groupe_ECS></Emetteur_ECS></Emetteur_ECS_Collection>`
/** They have one machine that warms a floor and a tank and cools the floor, and a humidifier that the unit does not use in winter. */
export const floorOffice = (...pairs) => change(electricOffice.replace(twoHeaters, floorOfIt), [`<Index>5</Index><Generateur_Collection>${electricity}</Generateur_Collection>`,
  `<Index>5</Index>${leaves({ Pos_Gen: 0, Id_Et: 0, Type_Gestion_Chaud_Gen: 2, Type_Gestion_Froid_Gen: 2 })}${tankOfIt}<Source_Amont_Collection><Source_Amont><Index>1</Index><Id_Fl_Amont>2</Id_Fl_Amont><Source_Amont_Air>1</Source_Amont_Air></Source_Amont></Source_Amont_Collection>`],
  ['<Is_Climatise>0<', '<Is_Climatise>1<'], ['<Type_Pgrm_Ch>2</Type_Pgrm_Ch>', '<Type_Pgrm_Ch>2</Type_Pgrm_Ch><Type_Pgrm_Fr>2</Type_Pgrm_Fr>'], ['<Emetteur_Collection>', tapsOfIt + '<Emetteur_Collection>'], ['<Is_Prechaud>0<', '<Type_Humidification>1</Type_Humidification><Is_Prechaud>0<'],
  ['<Id_Gen>5</Id_Gen></Distribution_Intergroupe_Chaud></Distribution_Intergroupe_Chaud_Collection>', '<Id_Gen>5</Id_Gen><Type_Prim>0</Type_Prim></Distribution_Intergroupe_Chaud></Distribution_Intergroupe_Chaud_Collection>' +
    '<Distribution_Intergroupe_Froid_Collection><Distribution_Intergroupe_Froid><Index>4</Index><Id_Gen>5</Id_Gen><Type_Prim>0</Type_Prim></Distribution_Intergroupe_Froid></Distribution_Intergroupe_Froid_Collection>' +
    '<Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_ECS><Index>7</Index><Type_Reseau_Intergroupe_ECS>0</Type_Reseau_Intergroupe_ECS><Id_Gen>5</Id_Gen></Distribution_Intergroupe_ECS></Distribution_Intergroupe_ECS_Collection>'], ...pairs)

const cellsOf = (name, cells, rows = 5) => `<${name}>${grid(cells, rows)}</${name}>`, plain = side => leaves({ [`Statut_Donnee_${side}`]: 1, [`Theta_Aval_Air_Eau_${side}`]: 1, [`Theta_Amont_Air_Eau_${side}`]: 1, [`Lim_Theta_${side}`]: 0, [`Valeur_Declaree_Defaut_${side}`]: 2,
  [`Fonctionnement_Compresseur_${side}`]: 2, [`Statut_Fonctionnement_Continu_${side}`]: 2, [`Statut_Taux_${side}`]: 2, [`Taux_${side}`]: 0, [`Id_Source_Amont_${side}`]: 1, [`Typo_Emetteur_${side}`]: 3 })
const reversible = `<Generateur_Thermodynamique_Elec_Autre><Rdim>2</Rdim><Sys_Thermo>1</Sys_Thermo>${plain('Ch')}${plain('Fr')}${cellsOf('COP', { '1,3': 3.9 })}${cellsOf('Pabs_Ch', { '1,3': 2 })}${cellsOf('COR_Ch', { '1,3': 2 })}` +
  `${cellsOf('EER', { '1,3': 2.9 })}${cellsOf('Pabs_Fr', { '1,3': 2.2 })}${cellsOf('COR_Fr', { '1,3': 2 })}</Generateur_Thermodynamique_Elec_Autre>`
const warmPipes = { Type_2nd: 1, Lvc: 15, Lhvc: 0, Id_Et: 0, Q2nd_Resid: 0.02, Umoyen_Vc_Ch: 0.2, Umoyen_Hvc_Ch: 0.2, Gest_2nd_Ch: 1, Mode_Reg_Debit_Ch: 3, Theta_Dep_Dim_Ch: 48, Theta_Ret_Dim_Ch: 0, Delta_Theta_Em_Dim_Ch: 8, Qnom_Ch: 0.3, Gest_Circ_2nd_Ch: 0, Pcirculateur_Ch: 0 }
const coldPipes = { Type_2nd: 1, Lvc: 15, Lhvc: 0, Id_Et: 0, Q2nd_Resid: 0.06, Umoyen_Vc_Fr: 0.2, Umoyen_Hvc_Fr: 0.2, Gest_2nd_Fr: 1, Mode_Reg_Debit_Fr: 3, Theta_Dep_Dim_Fr: 8, Theta_Ret_Dim_Fr: 0, Delta_Theta_Em_Dim_Fr: -4, Qnom_Fr: 0.6, Gest_Circ_2nd_Fr: 0, Pcirculateur_Fr: 0 }
const coilUnit = part => `<Emetteur>${leaves({ Is_emetteur_chaud: 1, Is_emetteur_froid: 1, Per_dos: 0, Typologie_Emetteur_Chaud: 1, Classe_Variation_Spatiale_Chaud: 3, Statut_Variation_Temporelle_Chaud: 2, Couple_Regulateur_Emetteur_Chaud: 1, Rat_s_ch: part, Rat_t_ch: 1,
  Typologie_Emetteur_Froid: 1, Classe_Variation_Spatiale_Froid: 2, Statut_Variation_Temporelle_Froid: 2, Couple_Regulateur_Emetteur_Froid: 1, Rat_s_fr: 0.5, Rat_t_fr: 1, Gest_vcv: 1, I_spv: 0, P_VCV_gv: 40, P_VCV_mv: 20, P_VCV_pv: 5, Id_Regul_Batt: 0, Q_v_recirc_GV: 600, Q_v_recirc_MV: 400, Q_v_recirc_PV: 200 })}` +
  `<Distribution_Groupe_Chaud>${leaves({ ...warmPipes, Id_Dist_1re: 6 })}</Distribution_Groupe_Chaud><Distribution_Groupe_Froid>${leaves({ ...coldPipes, Id_Dist_1re: 4 })}</Distribution_Groupe_Froid></Emetteur>`
const warmFloor = `<Emetteur>${leaves({ Is_emetteur_chaud: 1, Is_emetteur_froid: 0, Per_dos: 0.05, Typologie_Emetteur_Chaud: 3, Classe_Variation_Spatiale_Chaud: 1, Statut_Variation_Temporelle_Chaud: 2, Couple_Regulateur_Emetteur_Chaud: 1, Rat_s_ch: 0.3, Rat_t_ch: 1 })}` +
  `<Distribution_Groupe_Chaud>${leaves({ ...warmPipes, Id_Dist_1re: 7, Theta_Dep_Dim_Ch: 36, Delta_Theta_Em_Dim_Ch: 5 })}</Distribution_Groupe_Chaud></Emetteur>`
const shared = (side, index, more) => `<Distribution_Intergroupe_${side}>${leaves({ Index: index, Id_Gen: 6, Type_Prim: 1, Lvc_Prim: 4, Lhvc_Prim: 12, Id_Et: 0, ...more })}</Distribution_Intergroupe_${side}>`
const warmShared = { Umoyen_Vc_Prim_Ch: 0.2, Umoyen_Hvc_Prim_Ch: 0.25, Gest_Circ_Prim_Ch: 2, Pcirc_Prim_Ch: 60 }, liftOfIt = `<Ascenseur_Collection><Ascenseur>${leaves({ H: 7, Netage: 2, C: 1, Q: 500, V: 1, TechMac: 1, Cp: 0.5, ScVeille: 0 })}</Ascenseur></Ascenseur_Collection>`
const unitPipes = `<Distribution_CTA_Chaud_Collection><Distribution_CTA_Chaud>${leaves({ ...warmPipes, Lhvc: 6, Id_Gen: 6, Is_Prechaud: 1, Is_Antigel: 1, Is_ChaudHR: 0, Gest_Circ_2nd_Ch: 2, Pcirculateur_Ch: 25 })}</Distribution_CTA_Chaud></Distribution_CTA_Chaud_Collection>` +
  `<Distribution_CTA_Froid>${leaves({ ...coldPipes, Lhvc: 6, Id_Gen: 6, Gest_Circ_2nd_Fr: 2, Pcirculateur_Fr: 25 })}</Distribution_CTA_Froid>`
/** They have two reversible machines for the water of fan coils, a floor and the unit, an electric heater for the rest and a lift. */
export const circuitsOffice = (...pairs) => change(electricOffice.replace(/(<Emetteur>(?:(?!<\/Emetteur>).)*<\/Emetteur>)/s, coilUnit(0.35) + coilUnit(0.25) + warmFloor).replace('<Rat_s_ch>0.6<', '<Rat_s_ch>0.1<'),
  ['<Generation_Collection>', `<Generation_Collection><Generation><Index>6</Index>${leaves({ Pos_Gen: 0, Id_Et: 0, Type_Gestion_Chaud_Gen: 2, Type_Gestion_Froid_Gen: 2 })}<Generateur_Collection>${reversible}</Generateur_Collection>` +
    '<Source_Amont_Collection><Source_Amont><Index>1</Index><Id_Fl_Amont>2</Id_Fl_Amont><Source_Amont_Air>1</Source_Amont_Air></Source_Amont></Source_Amont_Collection></Generation>'],
  ['</Distribution_Intergroupe_Chaud_Collection>', `${shared('Chaud', 6, warmShared)}${shared('Chaud', 7, warmShared)}</Distribution_Intergroupe_Chaud_Collection>` +
    `<Distribution_Intergroupe_Froid_Collection>${shared('Froid', 4, { Umoyen_Vc_Prim_Fr: 0.2, Umoyen_Hvc_Prim_Fr: 0.25, Gest_Circ_Prim_Fr: 2, Pcirc_Prim_Fr: 60 })}</Distribution_Intergroupe_Froid_Collection>`],
  ['<Is_Climatise>0<', '<Is_Climatise>1<'], ['<Type_Pgrm_Ch>2</Type_Pgrm_Ch>', '<Type_Pgrm_Ch>2</Type_Pgrm_Ch><Type_Pgrm_Fr>2</Type_Pgrm_Fr>'], ['<Batiment_Collection><Batiment>', `<Batiment_Collection><Batiment>${liftOfIt}`],
  ['<Is_Prechaud>0<', `<T_ex_prechaud>14</T_ex_prechaud><T_cons_prechaud>18</T_cons_prechaud><Is_Antigel>1</Is_Antigel><T_sec_h_rep_LIM>0</T_sec_h_rep_LIM><Is_Prefroid>1</Is_Prefroid><T_ex_prefroid>24</T_ex_prefroid><T_cons_prefroid>20</T_cons_prefroid><Theta_dim_fr>12</Theta_dim_fr>${unitPipes}<Is_Prechaud>1<`], ...pairs)

/** An indoor unit for this part of the floor, and the generation and the pipes behind it: one reversible machine that blows warm and cold air (AMB-494). */
export const indoorUnit = part => coilUnit(part).replaceAll('<Type_2nd>1<', '<Type_2nd>0<').replace('<Gest_vcv>1<', '<Gest_vcv>3<').replace('<Rat_s_fr>0.5<', `<Rat_s_fr>${part}<`)
const airMachine = reversible.replace('<Rdim>2<', '<Rdim>1<').replace('<Sys_Thermo>1<', '<Sys_Thermo>2<').replaceAll('_Air_Eau_Ch>', '_Air_Exterieur_Air_Recycle>').replaceAll('_Air_Eau_Fr>', '_Air_Exterieur_Air_Recycle_Fr>')
  .replace(/<(COP|Pabs_Ch|COR_Ch)>.*?<\/\1>/g, (_, name) => cellsOf(name, { '3,3': { COP: 4, Pabs_Ch: 1.5, COR_Ch: 1 }[name] })).replace(/<(EER|Pabs_Fr|COR_Fr)>(.*?) ;[^;]*<\/\1>/g, '<$1>$2</$1>')
export const airGeneration = `<Generation><Index>6</Index>${leaves({ Pos_Gen: 0, Id_Et: 0, Type_Gestion_Chaud_Gen: 2, Type_Gestion_Froid_Gen: 2 })}<Generateur_Collection>${airMachine}</Generateur_Collection>` +
  '<Source_Amont_Collection><Source_Amont><Index>1</Index><Id_Fl_Amont>2</Id_Fl_Amont><Source_Amont_Air>1</Source_Amont_Air></Source_Amont></Source_Amont_Collection></Generation>'
export const airPipes = [['</Distribution_Intergroupe_Chaud_Collection>', '<Distribution_Intergroupe_Chaud><Index>6</Index><Id_Gen>6</Id_Gen></Distribution_Intergroupe_Chaud></Distribution_Intergroupe_Chaud_Collection>' +
  '<Distribution_Intergroupe_Froid_Collection><Distribution_Intergroupe_Froid><Index>4</Index><Id_Gen>6</Id_Gen></Distribution_Intergroupe_Froid></Distribution_Intergroupe_Froid_Collection>']]

/** The same file with what a study found for the year: Cep and Cep,nr with their ceilings, and DH. */
export const withYear = (text, values = {}) => change(text, ['</Sortie_Projet>', `<Sortie_Batiment_C_Collection><Sortie_Batiment_C><Index>1</Index>${
  leaves({ O_Cep_annuel: 70, O_Cep_Max: 90, O_Cep_nr_annuel: 65, O_Cep_nr_Max: 80, ...values })}</Sortie_Batiment_C></Sortie_Batiment_C_Collection></Sortie_Projet>`])

const outdoorAir = '<Source_Amont_Collection><Source_Amont><Index>1</Index><Id_Fl_Amont>2</Id_Fl_Amont><Source_Amont_Air>1</Source_Amont_Air></Source_Amont></Source_Amont_Collection>'
const heatsAlone = reversible.replace(/<(\w+_Fr|EER)>[^<]*<\/\1>/g, '').replace('<Typo_Emetteur_Ch>3<', '<Typo_Emetteur_Ch>2<')
/** They have two machines on outdoor air for radiators and the coil of the unit, and no cooling (AMB-676). */
export const radiatorOffice = (...pairs) => networkOffice([`<Generateur_Collection>${substation}</Generateur_Collection>`, `<Generateur_Collection>${heatsAlone}</Generateur_Collection>${outdoorAir}`], ['<Is_Rafnoc>4<', '<Is_Rafnoc>0<'], ...pairs)
/** One machine that can only heat, in the record for one use, with an electric heater behind it, two electric heaters without a tank for the taps, and panels that stand with the project (AMB-680 to AMB-682). */
const oneUse = heatsAlone.replace('<Rdim>2</Rdim><Sys_Thermo>1</Sys_Thermo>', leaves({ Rdim: 1, Sys_Thermo_Ch: 1, Id_FouGen_Mod: 1, Idpriorite_Ch: 1, Theta_Max_Am: -20, Theta_Min_Av: 60 })).replaceAll('Elec_Autre>', 'Elec_NonReversible>').replaceAll('<COP>', '<Performance>').replaceAll('</COP>', '</Performance>')
  .replace(/(<\/?(?:Statut_Donnee|Lim_Theta|Valeur_Declaree_Defaut|Fonctionnement_Compresseur|Statut_Fonctionnement_Continu|Statut_Taux|Taux|Id_Source_Amont|Typo_Emetteur|Pabs|COR))_Ch>/g, '$1>')
const joule = (kW, use, order) => `<Generateur_Effet_Joule>${leaves({ Rdim: 1, Pmax: kW, Id_Fou_Gen: use, ...order })}</Generateur_Effet_Joule>`
const byDefault = panels.replace(/<Onduleur_PV>.*?<Capteur_PV_Collection>/s, `<Onduleur_PV>${leaves({ Type_CourbeRend: 0, Valeur_Declaree_Defaut_Pac_Onduleur: 2, Pac_Onduleur: 0 })}<Capteur_PV_Collection>`).replace('<Valeur_Declaree_Defaut>3<', '<Valeur_Declaree_Defaut>0<').replace('<Mu>0.004<', '<Mu>0<').replace('<NOCT>45<', '<NOCT>0<')
export const backedOffice = (...pairs) => radiatorOffice([`<Generateur_Collection>${heatsAlone}</Generateur_Collection>`, `<Type_Priorite>2</Type_Priorite><Generateur_Collection>${oneUse}${joule(4, 1, { Idpriorite_Ch: 2 })}</Generateur_Collection>`],
  ['<Generation_Collection>', `<Generation_Collection><Generation>${leaves({ Index: 8, Pos_Gen: 0, Id_Et: 0, Type_Priorite: 1 })}<Generateur_Collection>${joule(1.5, 3)}${joule(2.5, 3)}</Generateur_Collection></Generation>`], ['<Emetteur_Collection>', tapsOfIt + '<Emetteur_Collection>'],
  ['</Distribution_Intergroupe_Chaud_Collection>', '</Distribution_Intergroupe_Chaud_Collection><Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_ECS><Index>7</Index><Type_Reseau_Intergroupe_ECS>0</Type_Reseau_Intergroupe_ECS><Id_Gen>8</Id_Gen></Distribution_Intergroupe_ECS></Distribution_Intergroupe_ECS_Collection>'],
  [panels, ''], ['<Parking_Collection>', byDefault + '<Parking_Collection>'], ...pairs)
const heatsTwice = forAll.replace(/<(\w+_Fr)>[^<]*<\/\1>/g, '').replaceAll('TripleService', 'DoubleService').replaceAll('Sys_Thermo_ts', 'Sys_Thermo_ds').replace('<Typo_Emetteur_Ch>3<', '<Typo_Emetteur_Ch>2<').replace('<Rdim>1<', '<Rdim>2<')
/** The same machines also warm a tank. */
export const radiatorsAndTank = (...pairs) => radiatorOffice([`<Generateur_Collection>${heatsAlone}</Generateur_Collection>`, tankOfIt.replace(forAll, heatsTwice)], ['<Emetteur_Collection>', tapsOfIt + '<Emetteur_Collection>'],
  ['</Distribution_Intergroupe_Chaud_Collection>', '</Distribution_Intergroupe_Chaud_Collection><Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_ECS><Index>7</Index><Type_Reseau_Intergroupe_ECS>0</Type_Reseau_Intergroupe_ECS><Id_Gen>5</Id_Gen></Distribution_Intergroupe_ECS></Distribution_Intergroupe_ECS_Collection>'], ...pairs)
/** The cooling mode in the record of a machine that also warms a tank. */
export const coolingBesideTank = leaves({ Statut_Donnee_Fr: 1, Theta_Aval_Air_Eau_Fr: 2, Theta_Amont_Air_Eau_Fr: 1 }) + running('_Fr') + table('_Fr', { '1,3': [3, 9], '3,3': [4.2, 7.5] })
