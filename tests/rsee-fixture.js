// A synthetic RSEE document for the importer tests. Every value is invented and round, it
// transcribes no real study, and the only "names" are markers the tests look for to prove that
// free text never reaches a declaration. Study files (*.xml) are ignored by git on purpose, so
// the fixture lives here as text.

const leaves = record => Object.entries(record).map(([name, value]) => `<${name}>${value}</${name}>`).join('')
const horizon = heights => Array.from({ length: 36 }, (_, i) => heights[i] ?? 0).join(' ')
const farMask = heights => `<Masque_Lointain_Azimutal><Index>1</Index><Name>MARKER-mask</Name><Gamma>${horizon(heights)}</Gamma>` +
  '<Vegetation>0</Vegetation><Debut_Vegetation>0</Debut_Vegetation><Fin_Vegetation>0</Fin_Vegetation></Masque_Lointain_Azimutal>'

function opaque(index, alpha, beta, area, kind, u, sf, buffer = 0, masks = '') {
  return `<Paroi_Opaque>${leaves({ Index: index, Name: 'MARKER-wall', Alpha: alpha, Beta: beta, Ak: area, Type_Paroi_Inclk: kind, Uk: u,
    Sf_ck: sf, Sf_ek: sf * 2, Is_Vegetalise: 0, T_Simul_Deb_V: 0, T_Simul_Fin_V: 0, Sfc_Vk: sf, Sfe_Vk: sf * 2, Id_Et: buffer })}` +
    `<Masque_Collection>${masks}</Masque_Collection></Paroi_Opaque>`
}

function bay(index, alpha, beta, area, choice, extra = {}, masks = '') {
  return `<Baie>${leaves({ Index: index, Name: 'MARKER-bay', Alpha: alpha, Beta: beta, Ab: area, Type_volume: 1, Type_Baie: 2,
    Choix_PM_GPM: choice, Typo_Permea_PM: choice ? 1 : 5, Uap_Vert: 1.1, Usp_Vert: 1.3, Uap_Horiz: 1.4, Usp_Horiz: 1.6,
    Sw1_sp_c: 0.4, Sw2_sp_c: 0.05, Sw3_sp_c: 0, Sw1_sp_e: 0.35, Sw2_sp_e: 0.04, Sw3_sp_e: 0, Tli_sp: 0.6, Tlid_sp: 0, Id_Et: 0,
    Prot_Ext: 1, Sw1_ap: 0, Sw2_ap: 0.02, Sw3_ap: 0.01, Tli_ap: 0.02, Tlid_ap: 0, M_suntracking_Sw_BC: '0 0 ;0 0', M_fixe_Sw_BC: '0 0 ;0 0',
    Type_Horl: 0, M_Horl_Jour: '0 0 0 ;0 0 0', Detec_Pres: 0, Loc_Occ_Pass: 0, PM2: 0, Exp_BR: 1, Baie_ouvrable: 1,
    Valeur_Saisie_Defaut_Rouvmax: 1, Type_Ouvrant: 0, Rouv_Max: 0.5, Has_Gestion_Auto_Ouverture: 0, ...extra })}` +
    `<Masque_Collection>${masks}</Masque_Collection></Baie>`
}

// In the engine input, Is_Detail_Calcul 0 marks a bridge described with its own orientation and 1 a bridge without geometry.
function bridge(index, detailed, alpha, beta, length, psi, buffer = 0, masks = '') {
  return `<Lineaire>${leaves({ Index: index, Name: 'MARKER-bridge', Is_Detail_Calcul: detailed ? 0 : 1, Alpha: alpha, Beta: beta, Ll: length,
    Psil: psi, Sf_cl: 0.002, Sf_el: 0.004, Id_Et: buffer })}<Masque_Collection>${masks}</Masque_Collection></Lineaire>`
}

const nearMasks = '<Masque_Horizontal><Index>1</Index><Dhm>0.5</Dhm><Dhp>0.2</Dhp><hp_b>2</hp_b></Masque_Horizontal>' +
  '<Masque_Vert_Gauche><Index>2</Index><Dvg>0.3</Dvg><Dpg>0.1</Dpg><lp_b>3</lp_b></Masque_Vert_Gauche>' +
  '<Masque_Vert_Droite><Index>3</Index><Dvd>0.3</Dvd><Dpd>0.1</Dpd><lp_b>3</lp_b></Masque_Vert_Droite>'

// `exact` gives a house in which nothing is approximated or left out with an effect on the Th-B
// results: a horizon of one height, manual shutters, no Venetian blind and no bay to the garage.
// `summer` adds the equipment which `importRseeSummer` reads: extract ventilation, inlets, a heat-pump tank and taps.
const mouth = leaves({ Index: 1, Type_Bouche_Conduit: 0, Cdep: 2, valeur_surface_conduit_rep: 1, A_cond_rep: 5, A_cond_souf: 0, Cdep_Value: 1.1,
  Classe_Etancheite: 3, Ratfuitevc: 0.25, Qv_rep_pointe: 144, Qv_rep_base: 60, Qv_souf_pointe: 0, Qv_souf_base: 0 })
const fan = leaves({ Index: 1, Type_Ventilation_Mecanique: 0, Pvent_base_rep: 10, Pvent_pointe_rep: 20, Dugd: 0 })
const summerParts = '<Entree_Air_Collection>' + [20, 30].map((module, i) => `<Entree_Air>${leaves({ Index: i + 1, Type_entree_air: 0, Module: module, R_f: 1 })}</Entree_Air>`).join('') +
  `</Entree_Air_Collection><Bouche_Conduit_Collection><Bouche_Conduit>${mouth}</Bouche_Conduit></Bouche_Conduit_Collection>` +
  `<Emetteur_ECS_Collection><Emetteur_ECS>${leaves({ Index: 1, app_ecs: 1, Rat_em_e: 1, part_em_e_melangeurs: 0, part_em_e_mitigeur_thermo: 1, part_em_e_temporisateur: 0 })}` +
  `<Distribution_Groupe_ECS>${leaves({ Index: 1, delta_lvc: 0, l_vc_2nd_e: 8, l_hvc_2nd_e: 0, nb_dist_2nd_e: 1, d_int_2nd_e: 12 })}</Distribution_Groupe_ECS></Emetteur_ECS></Emetteur_ECS_Collection>`
// `energy` adds to that what `importRseeEnergy` reads: radiators on the heat pump of the tank, an electric emitter with its own generation, and their circuits.
const matrix = (rows, columns, cells) => Array.from({ length: rows }, (_, i) => Array.from({ length: columns }, (_, j) => cells[i + '/' + j] ?? 0).join(' ')).join(' ;')
const emitterOf = (index, share, spatial, variation, circuit) => `<Emetteur>${leaves({ Index: index, Name: 'MARKER-emitter', Is_emetteur_chaud: 1, Is_emetteur_froid: 0, Per_dos: 0,
  Carac_Haut_Plafond: 0, Typologie_Emetteur_Chaud: 2, Classe_Variation_Spatiale_Chaud: spatial, Statut_Variation_Temporelle_Chaud: 0, Delta_Temp_vt_ch: variation,
  detection_presence: 0, Rat_s_ch: share, Rat_t_ch: 1 })}<Distribution_Groupe_Chaud>${leaves(circuit)}</Distribution_Groupe_Chaud></Emetteur>`
const energyEmitters = emitterOf(1, 0.9, 5, 0.4, { Type_2nd: 1, Lvc: 40, Lhvc: 0, Q2nd_Resid: 0, Id_Et: 0, Id_Dist_1re: 1, Gest_2nd_Ch: 3, Mode_Reg_Debit_Ch: 3, Theta_Dep_Dim_Ch: 45,
  Delta_Theta_Em_Dim_Ch: 5, Qnom_Ch: 0.5, Umoyen_Vc_Ch: 0.3, Umoyen_Hvc_Ch: 0, Gest_Circ_2nd_Ch: 3, Pcirculateur_Ch: 25 }) + emitterOf(2, 0.1, 4, 0.3, { Type_2nd: 0, Id_Dist_1re: 2 })
const heater = (index, power, priority) => `<Generateur_Effet_Joule>${leaves({ Index: index, Rdim: 1, Pmax: power, Id_Fou_Gen: 1, Idpriorite_Ch: priority })}</Generateur_Effet_Joule>`
const sharedPump = leaves({ Index: 1, Name: 'MARKER-pump', Rdim: 1, Id_Source_Amont: 1, Idpriorite_Ch: 1, Sys_Thermo_ds: 1,
  Statut_Donnee_Ch: 1, Theta_Aval_Air_Eau_Ch: 2, Theta_Amont_Air_Eau_Ch: 2, Performance_Ch: matrix(5, 5, { '1/1': 2.8, '1/3': 4, '2/1': 2.2, '2/3': 3.2 }),
  Pabs_Ch: matrix(5, 5, { '1/1': 2, '1/3': 1.5, '2/1': 2.4, '2/3': 1.8 }), COR_Ch: matrix(5, 5, { '1/1': 1, '1/3': 1, '2/1': 1, '2/3': 2 }), Lim_Theta_Ch: 0,
  Statut_Donnee_Ecs: 1, Theta_Aval_Air_Eau_Ecs: 1, Theta_Amont_Air_Eau_Ecs: 1, Performance_Ecs: matrix(7, 5, { '4/2': 2.7 }), Pabs_Ecs: matrix(7, 5, { '4/2': 1.2 }),
  COR_Ecs: matrix(7, 5, { '4/2': 1 }), Lim_Theta_Ecs: 0, Statut_Fonct_Part_Ch: 1, Fonctionnement_Compresseur_Ch: 1, Statut_Fonctionnement_Continu_Ch: 2,
  Statut_Taux_Ch: 0, Taux_Ch: 0.015, Typo_Emetteur_Ch: 2 })
const energyGenerations = index => `<Generation>${leaves({ Index: 11, Id_Bat: index, Pos_Gen: 1, Type_Priorite: 2, Idraccord_Reseau_Gen: 0, Type_Gestion_Chaud_Gen: 2 })}` +
  `<Generateur_Collection>${heater(1, 3, 2)}</Generateur_Collection><Production_Stockage_ECS_Collection><Production_Stockage>` +
  leaves({ Index: 1, Type_prod_stockage: 1, Id_Fou_Sto: 3, nb_assembl: 1, V_tot: 200, UA_S: 3, Valeur_Certifiee_Justifiee_Defaut: 2, Statut_faux: 1, f_aux: 0.5, Theta_Cons: 55,
    Theta_Max: 90, type_gest_th_base: 0, Statut_Delta_Theta_Base: 1, Delta_Theta_base: 3, hech_base: 0, z_reg_base: 1, type_gest_th_appoint: 1, Statut_Delta_Theta_Appoint: 2,
    Delta_Theta_appoint: 2, hech_appoint: 0.5, z_appoint: 3, z_reg_appoint: 4 }) +
  `<Source_Ballon_Base_Collection><Source_Ballon_Base_Thermodynamique_Elec_DoubleService>${sharedPump}</Source_Ballon_Base_Thermodynamique_Elec_DoubleService></Source_Ballon_Base_Collection>` +
  `<Source_Ballon_Appoint_Collection><Source_Ballon_Appoint_Effet_Joule>${leaves({ Index: 1, Rdim: 1, Pmax: 1.5, Id_Fou_Gen: 3 })}</Source_Ballon_Appoint_Effet_Joule></Source_Ballon_Appoint_Collection>` +
  `</Production_Stockage></Production_Stockage_ECS_Collection><Source_Amont_Collection><Source_Amont>${leaves({ Index: 1, Id_Fl_Amont: 2, Source_Amont_Air: 1 })}</Source_Amont></Source_Amont_Collection></Generation>` +
  `<Generation>${leaves({ Index: 12, Id_Bat: index, Pos_Gen: 1, Type_Priorite: 1 })}<Generateur_Collection>${heater(2, 1, 1)}</Generateur_Collection></Generation>`
const energyBranches = '<Distribution_Intergroupe_Chaud_Collection>' + [11, 12].map((generation, i) => `<Distribution_Intergroupe_Chaud>${leaves({ Index: i + 1, Type_Prim: 0, Lvc_Prim: 0,
  Lhvc_Prim: 0, Pcirc_Prim_Ch: 0, Id_Gen: generation })}</Distribution_Intergroupe_Chaud>`).join('') + '</Distribution_Intergroupe_Chaud_Collection>'
const summerTank = index => `<Generation><Index>${index + 1}</Index><Id_Bat>${index}</Id_Bat><Pos_Gen>1</Pos_Gen><Production_Stockage_ECS_Collection><Production_Stockage>` +
  leaves({ Index: 1, Type_prod_stockage: 1, Id_Fou_Sto: 3, nb_assembl: 1, V_tot: 200, UA_S: 3, Valeur_Certifiee_Justifiee_Defaut: 2 }) +
  '<Source_Ballon_Base_Collection><Source_Ballon_Base_Thermodynamique_Elec><Index>1</Index></Source_Ballon_Base_Thermodynamique_Elec></Source_Ballon_Base_Collection>' +
  '</Production_Stockage></Production_Stockage_ECS_Collection></Generation>'

// The rooms of an office: a record says which kind of room it is, its part of the floor and the part of that with daylight. The lamps are those of a project.
const room = (index, kind, share, daylit) => `<Eclairage>${leaves({ Index: index, Name: 'MARKER-room', Locaux_Bureau: kind, Locaux_Commerce: 0, Eiproj: 500, Rat_local: share,
  Ratio_ecl_nat: daylit, Fr_Grad_Ecl: 1, Pecl_tot: 9, Pecl_aux: 0, Gest_Ecl: 1, Grad_Ecl: 1 })}</Eclairage>`
const officeRooms = `<Eclairage_Collection>${room(1, 0, 0.5, 0.8) + room(2, 1, 0.125, 1) + room(3, 2, 0.25, 0.25) + room(4, 3, 0.125, 0)}</Eclairage_Collection>`
/** What another use has in the place of the values of homes. Offices have a useful area, no homes, and the air of Annexe III Tableau 56-1. */
const ofUse = { 3: { zone: { NB_logement: 0 }, rooms: officeRooms,
  group: { SU: 100, SHAB: 0, Delta_trav_surv: 0, Def_Httf: 1, Httf: 2.1, Qv_occ_BBIO: 400, Qv_inocc_BBIO: 60 } } }
const ofHomes = { zone: {}, rooms: '', group: {} }

function building(index, { usage = 1, dwellings = 1, zones = 1, exact = false, energy = false, summer = energy } = {}) {
  const own = ofUse[usage] ?? ofHomes
  const group = `<Groupe>${leaves({ Index: 1, Name: 'MARKER-group', SU: 0, SHAB: 100, V: 250, Def_Httf: 0, Httf: 1.5, Delta_trav_surv: 1,
    Is_Hall: 0, Categorie_CE: 1, Is_Climatise: 0, Exp_BR_Groupe: 1, S_combles: 0, Qv_occ_BBIO: 120, Qv_inocc_BBIO: 0, ...own.group, ...(energy ? { Type_Pgrm_Ch: 2 } : {}) })}` +
    '<Paroi_opaque_Collection>' +
      opaque(1, 0, 90, 20, 1, 0.2, 0.004, 0, farMask(exact ? Array(36).fill(10) : { 17: 10, 18: 20, 19: 10 })) + opaque(2, 90, 90, 22, 1, 0.2, 0.004) +
      opaque(3, 180, 90, 25, 1, 0.2, 0.004) + opaque(4, 325, 90, 15, 1, 0.2, 0.004) + opaque(5, 270, 90, 10, 1, 0.3, 0, 7) +
      opaque(6, 0, 0, 100, 2, 0.15, 0.003) + opaque(7, 0, 180, 100, 3, 0.18, 0) +
    '</Paroi_opaque_Collection><Lineaire_Collection>' +
      bridge(1, true, 180, 90, 40, 0.1) + bridge(2, false, 0, 90, 10, 0.2, 0, farMask({ 18: 15 })) + bridge(3, true, 270, 90, 5, 0.3, 7) +
    `</Lineaire_Collection><Emetteur_Collection>${energy ? energyEmitters : '<Emetteur><Index>1</Index><Name>MARKER-emitter</Name></Emetteur>'}</Emetteur_Collection>` +
    `<Inertie>${leaves({ Index: 1, Type_Inertie_Quotidienne: 0, Amq_surf: 2.5, Cmq_surf: 165, Type_Inertie_Sequentielle: 3,
      ...(summer ? { Ams_surf: 2, Cms_surf: 0, Type_Inertie_Annuelle: 0, Ama_surf: 1, Cma_surf: 300 } : {}) })}</Inertie>` +
    `<Permeabilite>${leaves({ Index: 1, Valeur_Saisie_Defaut_Q4PaSurf: 1, Q4PaSurf: 0.6, id_echantillonnage_permea: 1 })}</Permeabilite>` +
    '<Baie_Collection>' +
      bay(1, 0, 90, 6, 2, {}, nearMasks) + bay(2, 90, 90, 3, exact ? 3 : 1) + bay(3, 0, 45, 1, 0) + bay(4, 180, 90, 2, exact ? 0 : 8) +
      bay(5, 270, 90, 2, 0, { Id_Et: exact ? 0 : 7 }) + bay(6, 270, 90, 1, summer ? 3 : 5, { Prot_Ext: 0, Baie_ouvrable: 0, Exp_BR: 2 }) +
    '</Baie_Collection>' + (summer ? summerParts : '') + own.rooms + '</Groupe>'
  const zone = `<Zone>${leaves({ Index: 1, Name: 'MARKER-zone', Usage: usage, Nocc: 4, NB_logement: dwellings, Hauteur: 0.3,
    Hauteur_Zone: 2.6, Is_Traversant: 1, ...own.zone })}<Groupe_Collection>${group}</Groupe_Collection>` +
    `<Ventilation_Mecanique_Collection><Ventilation_Mecanique>${summer ? fan : '<Index>1</Index>'}</Ventilation_Mecanique></Ventilation_Mecanique_Collection></Zone>`
  return `<Batiment><Index>${index}</Index><Name>MARKER-building</Name><Description>MARKER 1 rue Inventée</Description>` +
    '<Espace_Tampon_Collection><Espace_Tampon_Non_Solarise><Index>7</Index><Name>MARKER-garage</Name><b_et_ns>0.8</b_et_ns></Espace_Tampon_Non_Solarise></Espace_Tampon_Collection>' +
    `<Zone_Collection>${zone.repeat(zones)}</Zone_Collection></Batiment>`
}

const series = (name, values) => `<${name}>${values.map((value, i) =>
  `<Sortie_Mensuelle><Index>${i + 1}</Index><Mois>${i + 1}</Mois><Valeur>${value}</Valeur></Sortie_Mensuelle>`).join('')}</${name}>`

function output(index) {
  const heating = [6, 5, 3, 1, 0, 0, 0, 0, 0, 1, 3, 6], cooling = [0, 0, 0, 0, 0, 1, 2, 2, 0, 0, 0, 0], lighting = Array(12).fill(0.2)
  return `<Sortie_Batiment_B><Index>${index}</Index><Name>MARKER-building</Name><O_SREF>100</O_SREF>` +
    series('O_B_Ch_mois', heating) + series('O_B_Fr_mois', cooling) + series('O_B_Ecl_mois', lighting) +
    leaves({ O_B_Ch_annuel: 25, O_B_Fr_annuel: 5, O_B_Ecl_annuel: 2.4, O_Bbio_pts_annuel: 72, O_Bbio_Max: 75 }) +
    series('O_Bbio_pts_mois', heating.map((value, i) => 2 * value + 2 * cooling[i] + 1)) +
    `<Sortie_Zone_B_Collection><Sortie_Zone_B><Index>1</Index>${leaves({ H_Th_op: 55.4, Hg_es_hiver: 16, H_Th_PT: 7.2 })}</Sortie_Zone_B></Sortie_Zone_B_Collection>` +
    '</Sortie_Batiment_B>'
}

// The Th-C and Th-D parts of the results. `printed` replaces values, and undefined leaves a field out.
const printed = values => leaves(Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)))
const energy = (index, values = {}) => `<Sortie_Batiment_C><Index>${index}</Index><Name>MARKER-building</Name>` +
  printed({ O_Cep_annuel: 60, O_Cep_Max: 80, O_Cep_nr_annuel: 50, O_Cep_nr_Max: 55, ...values, groups: undefined }) + '</Sortie_Batiment_C>'
const summer = (index, { groups = 1, ...values } = {}) => `<Sortie_Batiment_D><Index>${index}</Index><Sortie_Zone_D_Collection><Sortie_Zone_D><Index>1</Index>` +
  `<Sortie_Groupe_D_Collection>${`<Sortie_Groupe_D><Index>1</Index>${printed({ O_NbDegresHeures: 600, O_NbDegresHeures_max: 1250, ...values })}</Sortie_Groupe_D>`.repeat(groups)}` +
  '</Sortie_Groupe_D_Collection></Sortie_Zone_D></Sortie_Zone_D_Collection></Sortie_Batiment_D>'

/**
 * A study file. `buildings` lists the option records of the buildings to include. The default is one
 * importable house; `{ usage: 2 }` gives collective housing, `{ usage: 3 }` offices and `{ exact: true }` a house which the
 * importer carries without any approximation that can change a result. `full` adds the results of Th-C and Th-D,
 * and an object in its place replaces values of theirs.
 */
export function syntheticRsee({ buildings = [{}], version = '2025.E1.0.0', department = 69, altitude = 0, results = true, full = false, dialect = false } = {}) {
  const input = `<Entree_Projet>${leaves({ Index: 1, Name: 'MARKER-project', Description: 'MARKER description', Date: '01/01/2000', Version: version })}` +
    '<Generation_Collection><Generation><Index>1</Index><Name>MARKER-boiler</Name></Generation>' +
    buildings.map((options, i) => options.energy ? energyGenerations(i + 1) : options.summer ? summerTank(i + 1) : '').join('') + '</Generation_Collection>' + (buildings.some(options => options.energy) ? energyBranches : '') +
    `<Batiment_Collection>${buildings.map((options, i) => building(i + 1, options)).join('')}</Batiment_Collection>` +
    `<Simu>${leaves({ Index: 1, Mode: 3, Departement: department, Altitude: altitude, ...(buildings.some(options => options.energy) ? { Date_depot_PC: '2025-02-01' } : {}) })}</Simu></Entree_Projet>`
  // In another order than the buildings, so that only their Index can tell whose they are.
  const each = record => buildings.map((_, i) => record(i + 1, full === true ? {} : full)).reverse().join('')
  const others = `<Sortie_Batiment_C_Collection>${each(energy)}</Sortie_Batiment_C_Collection>` +
    `<Sortie_Batiment_D_Collection>${each(summer)}</Sortie_Batiment_D_Collection>`
  const out = results ? `<Sortie_Projet><Index>1</Index><Sortie_Batiment_B_Collection>${buildings.map((_, i) => output(i + 1)).join('')}</Sortie_Batiment_B_Collection>${full ? others : ''}</Sortie_Projet>` : ''
  const body = '<projet xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" version="1">' +
    '<Datas_Comp version="9999.D0.0.0"><donnees_generales><maitre_ouvrage><nom>MARKER &amp; owner</nom></maitre_ouvrage></donnees_generales></Datas_Comp>' +
    `<RSET><!-- MARKER comment -->${input}${out}</RSET><RSEnv version="9999"><lot><![CDATA[MARKER <carbon>]]></lot></RSEnv></projet>`
  // The second dialect seen in real exports: a byte-order mark, a stylesheet instruction and CRLF line ends.
  return dialect ? '\uFEFF<?xml version="1.0" encoding="utf-8" standalone="yes"?>\r\n<?xml-stylesheet type="text/xsl" href="x.xsl"?>\r\n' +
    body.replaceAll('><', '>\r\n  <') + '\r\n' : '<?xml version="1.0" encoding="utf-8"?>' + body
}

/**
 * A building of flats in two zones, and each zone as a building of its own. Air crosses the two flats of the first in
 * winter. The three of the second have openings on one side, 1.5 times the surfaces, another height and more air leaks.
 */
export function zonedFlats(change = text => text) {
  const file = syntheticRsee({ buildings: [{ usage: 2, dwellings: 2, exact: true }], full: true }), [first] = file.match(/<Zone>.*<\/Zone>/s)
  const second = first.replace(/<(SHAB|V|Ak|Ab|Ll|Qv_occ_BBIO)>([\d.]+)</g, (_, name, value) => `<${name}>${1.5 * value}<`)
    .replace('<NB_logement>2<', '<NB_logement>3<').replace('<Is_Traversant>1<', '<Is_Traversant>0<').replace('<Delta_trav_surv>1<', '<Delta_trav_surv>0<')
    .replace('<Hauteur_Zone>2.6<', '<Hauteur_Zone>5.2<').replace('<Q4PaSurf>0.6<', '<Q4PaSurf>0.9<')
  const holding = (...zones) => file.replace(first, () => zones.join(''))
  return { whole: holding(first, change(second)), swapped: holding(second, first), alone: [holding(first), holding(second)], holding, first, second }
}

/**
 * Flats in one zone and three groups that share its air: 100 m² with walls and roof of U 0.6, 150 m² and 100 m² as the usual ones.
 * `grouped` writes other groups, `marked` calls one the Hall, and `sized` makes one larger.
 */
export function groupedFlats() {
  const file = syntheticRsee({ buildings: [{ usage: 2, dwellings: 7, exact: true }], full: true }), [usual] = file.match(/<Groupe>.*<\/Groupe>/s)
  const sized = (group, factor) => group.replace(/<(SHAB|V|Ak|Ab|Ll|Qv_occ_BBIO)>([\d.]+)</g, (_, name, value) => `<${name}>${factor * value}<`)
  const cold = usual.replace(/<Uk>[\d.]+</g, '<Uk>0.6<'), large = sized(usual, 1.5), marked = group => group.replace('<Is_Hall>0<', '<Is_Hall>1<')
  const grouped = (groups, homes = 7) => file.replace(usual, () => groups.join('')).replace('<NB_logement>7<', `<NB_logement>${homes}<`)
  return { whole: grouped([cold, large, usual]), grouped, sized, marked, cold, large, usual }
}
