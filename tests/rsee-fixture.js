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
function building(index, { usage = 1, dwellings = 1, zones = 1, exact = false } = {}) {
  const group = `<Groupe>${leaves({ Index: 1, Name: 'MARKER-group', SU: 0, SHAB: 100, V: 250, Def_Httf: 0, Httf: 1.5, Delta_trav_surv: 1,
    Is_Hall: 0, Categorie_CE: 1, Is_Climatise: 0, Exp_BR_Groupe: 1, S_combles: 0, Qv_occ_BBIO: 120, Qv_inocc_BBIO: 0 })}` +
    '<Paroi_opaque_Collection>' +
      opaque(1, 0, 90, 20, 1, 0.2, 0.004, 0, farMask(exact ? Array(36).fill(10) : { 17: 10, 18: 20, 19: 10 })) + opaque(2, 90, 90, 22, 1, 0.2, 0.004) +
      opaque(3, 180, 90, 25, 1, 0.2, 0.004) + opaque(4, 325, 90, 15, 1, 0.2, 0.004) + opaque(5, 270, 90, 10, 1, 0.3, 0, 7) +
      opaque(6, 0, 0, 100, 2, 0.15, 0.003) + opaque(7, 0, 180, 100, 3, 0.18, 0) +
    '</Paroi_opaque_Collection><Lineaire_Collection>' +
      bridge(1, true, 180, 90, 40, 0.1) + bridge(2, false, 0, 90, 10, 0.2, 0, farMask({ 18: 15 })) + bridge(3, true, 270, 90, 5, 0.3, 7) +
    '</Lineaire_Collection><Emetteur_Collection><Emetteur><Index>1</Index><Name>MARKER-emitter</Name></Emetteur></Emetteur_Collection>' +
    `<Inertie>${leaves({ Index: 1, Type_Inertie_Quotidienne: 0, Amq_surf: 2.5, Cmq_surf: 165, Type_Inertie_Sequentielle: 3 })}</Inertie>` +
    `<Permeabilite>${leaves({ Index: 1, Valeur_Saisie_Defaut_Q4PaSurf: 1, Q4PaSurf: 0.6, id_echantillonnage_permea: 1 })}</Permeabilite>` +
    '<Baie_Collection>' +
      bay(1, 0, 90, 6, 2, {}, nearMasks) + bay(2, 90, 90, 3, exact ? 3 : 1) + bay(3, 0, 45, 1, 0) + bay(4, 180, 90, 2, exact ? 0 : 8) +
      bay(5, 270, 90, 2, 0, { Id_Et: exact ? 0 : 7 }) + bay(6, 270, 90, 1, 5, { Prot_Ext: 0, Baie_ouvrable: 0, Exp_BR: 2 }) +
    '</Baie_Collection></Groupe>'
  const zone = `<Zone>${leaves({ Index: 1, Name: 'MARKER-zone', Usage: usage, Nocc: 4, NB_logement: dwellings, Hauteur: 0.3,
    Hauteur_Zone: 2.6, Is_Traversant: 1 })}<Groupe_Collection>${group}</Groupe_Collection>` +
    '<Ventilation_Mecanique_Collection><Ventilation_Mecanique><Index>1</Index></Ventilation_Mecanique></Ventilation_Mecanique_Collection></Zone>'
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
 * importable house; `{ usage: 2 }` gives collective housing and `{ exact: true }` a house which the
 * importer carries without any approximation that can change a result. `full` adds the results of Th-C and Th-D,
 * and an object in its place replaces values of theirs.
 */
export function syntheticRsee({ buildings = [{}], version = '2025.E1.0.0', department = 69, altitude = 0, results = true, full = false, dialect = false } = {}) {
  const input = `<Entree_Projet>${leaves({ Index: 1, Name: 'MARKER-project', Description: 'MARKER description', Date: '01/01/2000', Version: version })}` +
    '<Generation_Collection><Generation><Index>1</Index><Name>MARKER-boiler</Name></Generation></Generation_Collection>' +
    `<Batiment_Collection>${buildings.map((options, i) => building(i + 1, options)).join('')}</Batiment_Collection>` +
    `<Simu>${leaves({ Index: 1, Mode: 3, Departement: department, Altitude: altitude })}</Simu></Entree_Projet>`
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
