// Invented study files with a heat pump water heater in each home, for the readers of the heating beside it.
import { expect } from 'vitest'
import { compileDeclaration, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { syntheticRsee } from './rsee-fixture.js'

export const codes = notes => notes.map(note => note.code)
export const leaves = record => Object.entries(record).map(([name, value]) => `<${name}>${value}</${name}>`).join('')
export const replaced = (text, from, to) => { expect(text.match(from), String(from)).not.toBeNull(); return text.replace(from, to) }
export const matrix = (columns, column, value) => Array.from({ length: 7 }, (_, i) => Array.from({ length: columns }, (_, j) => i === 4 && j === column ? value : 0).join(' ')).join(' ;')

export const outdoor = { machine: { Sys_Thermo_Ecs: 1, Theta_Aval_Air_Eau_Ecs: 1, Theta_Amont_Air_Eau_Ecs: 1, Performance: matrix(5, 2, 2.9), Pabs: matrix(5, 2, 0.4), COR: matrix(5, 2, 1) },
  source: { Source_Amont_Air: 1, Id_SF_Extraction: 0, Tair_Lim: 0 } }
export const extracted = { machine: { Sys_Thermo_Ecs: 2, Theta_Aval_Air_Extrait_Eau_Ecs: 1, Theta_Amont_Air_Extrait_Eau_Ecs: 1, Performance: matrix(6, 3, 3.5), Pabs: matrix(6, 3, 0.3), COR: matrix(6, 3, 1) },
  source: { Source_Amont_Air: 3, Id_SF_Extraction: 1, Tair_Lim: 3 } }

export const emitterOf = (index, share, branch) => `<Emetteur>${leaves({ Index: index, Name: 'MARKER-heater', Is_emetteur_chaud: 1, Is_emetteur_froid: 0, Typologie_Emetteur_Chaud: 2,
  Classe_Variation_Spatiale_Chaud: 4, Statut_Variation_Temporelle_Chaud: 0, Delta_Temp_vt_ch: 0.3, detection_presence: 1, Rat_s_ch: share, Rat_t_ch: 1 })}` +
  `<Distribution_Groupe_Chaud>${leaves({ Type_2nd: 0, Id_Dist_1re: branch })}</Distribution_Groupe_Chaud></Emetteur>`
export const heatersOf = (index, count, power) => `<Generation>${leaves({ Index: index, Id_Bat: 1, Pos_Gen: 1, Type_Priorite: 1, Idraccord_Reseau_Gen: 0, Type_Gestion_Chaud_Gen: 2 })}` +
  `<Generateur_Collection><Generateur_Effet_Joule>${leaves({ Index: index, Rdim: count, Pmax: power, Id_Fou_Gen: 1, Idpriorite_Ch: 1 })}</Generateur_Effet_Joule></Generateur_Collection></Generation>`
export const branchOf = (index, generation) => `<Distribution_Intergroupe_Chaud>${leaves({ Index: index, Type_Prim: 0, Lvc_Prim: 0, Lhvc_Prim: 0, Pcirc_Prim_Ch: 0, Id_Gen: generation })}</Distribution_Intergroupe_Chaud>`
export const waterOf = (count, { machine, source }) => `<Generation>${leaves({ Index: 20, Id_Bat: 1, Pos_Gen: 1, Type_Priorite: 2, Idraccord_Reseau_Gen: 0, Type_Gestion_Chaud_Gen: 2 })}` +
  '<Production_Stockage_ECS_Collection><Production_Stockage>' +
  leaves({ Index: 1, Type_prod_stockage: 1, Id_Fou_Sto: 3, nb_assembl: count, V_tot: 180, UA_S: 1.9, Valeur_Certifiee_Justifiee_Defaut: 2, Nature_Ballon: 5, Statut_faux: 1, f_aux: 0.5, Theta_Cons: 55,
    Theta_Max: 90, type_gest_th_base: 0, Statut_Delta_Theta_Base: 1, Delta_Theta_base: 3, hech_base: 0, z_reg_base: 1, type_gest_th_appoint: 1, Statut_Delta_Theta_Appoint: 1,
    Delta_Theta_appoint: 8, hech_appoint: 0.4, z_appoint: 1, z_reg_appoint: 2 }) +
  `<Source_Ballon_Base_Collection><Source_Ballon_Base_Thermodynamique_Elec>${leaves({ Index: 1, Name: 'MARKER-machine', Rdim: 1, Id_Source_Amont: 1, Idpriorite_Ecs: 1, Statut_Donnee: 1,
    ...machine, Statut_Val_Pivot: 0, Val_Cop: 0, Val_Pabs: 0, Lim_Theta: 1, Theta_Max_Av: 65, Theta_Min_Am: -5, Valeur_Declaree_Defaut: 1, Fonctionnement_Compresseur: 2,
    Statut_Taux: 0, Taux: 0 })}</Source_Ballon_Base_Thermodynamique_Elec></Source_Ballon_Base_Collection>` +
  `<Source_Ballon_Appoint_Collection><Source_Ballon_Appoint_Effet_Joule>${leaves({ Index: 1, Rdim: 1, Pmax: 1.6, Id_Fou_Gen: 3 })}</Source_Ballon_Appoint_Effet_Joule></Source_Ballon_Appoint_Collection>` +
  `</Production_Stockage></Production_Stockage_ECS_Collection><Source_Amont_Collection><Source_Amont>${leaves({ Index: 1, Id_Fl_Amont: 2, ...source, Pvent_Gaine: 0 })}</Source_Amont></Source_Amont_Collection></Generation>`

/** The heaters once for all homes, or once for each. */
const electric = (count, homes, apart) => apart
  ? { emitters: homes.map(i => emitterOf(i, 1 / count, i)).join(''), generations: homes.map(i => heatersOf(i, 1, 4.5)).join(''), branches: homes.map(i => branchOf(i, i)).join('') }
  : { emitters: emitterOf(1, 1, 1), generations: heatersOf(1, 1, 4.5 * count), branches: branchOf(1, 1) }

/** One invented home, or `count` of them written as one zone and one group: with electric heaters or with the given `equipment`. Without `water` that equipment heats the water too. */
export function study(count = 1, { usage = 1, water = outdoor, apart = false, equipment } = {}) {
  let xml = syntheticRsee({ buildings: [{ exact: true, energy: true, dwellings: count, usage }] })
  const homes = Array.from({ length: count }, (_, i) => i + 1), fill = (name, inside) => { xml = replaced(xml, new RegExp(`<${name}>.*</${name}>`, 's'), `<${name}>${inside}</${name}>`) }
  const each = (name, share = text => text) => { xml = replaced(xml, new RegExp(`<${name}>.*?</${name}>`, 's'), text => homes.map(() => share(text)).join('')) }
  const { emitters, generations, branches } = equipment ?? electric(count, homes, apart)
  fill('Emetteur_Collection', emitters)
  fill('Generation_Collection', generations + (water ? waterOf(count, water) : ''))
  fill('Distribution_Intergroupe_Chaud_Collection', branches)
  xml = replaced(xml, /<(SHAB|V|Ak|Ab|Ll|Qv_occ_BBIO|Pvent_base_rep|Pvent_pointe_rep)>([\d.]+)</g, (_, name, value) => `<${name}>${count * value}<`)
  each('Emetteur_ECS', text => text.replace('<Rat_em_e>1<', `<Rat_em_e>${1 / count}<`))
  if (usage === 2) xml = replaced(xml, /<Rat_em_e>/g, '<nb_lgt_gr_em_e>1</nb_lgt_gr_em_e><Rat_em_e>')
  xml = replaced(xml, '<Qv_rep_base>', '<R_rep>0.6</R_rep><Qv_rep_base>')
  each('Bouche_Conduit')
  return replaced(xml, /(<Entree_Air_Collection>)(.*?)(<\/Entree_Air_Collection>)/s, (_, start, inlets, end) => start + inlets.repeat(count) + end)
}
/**
 * Four flats with two sorts of water heaters: three flats with 60 % of the floor on two tanks of 150 L, and one flat with a large bath on a tank of 270 L.
 * The pipes of the first three are 12 m in all, and those of the last 14 m.
 */
export function twoWaterHeaters({ first = outdoor, second = outdoor } = {}) {
  let xml = study(4, { usage: 2 })
  const taps = [{ homes: 3, share: 0.6, bath: 1, length: 12 }, { homes: 1, share: 0.4, bath: 4, length: 14 }]
  xml = replaced(xml, /<Emetteur_ECS_Collection>.*<\/Emetteur_ECS_Collection>/s, text => {
    const [one] = text.match(/<Emetteur_ECS>.*?<\/Emetteur_ECS>/s)
    return `<Emetteur_ECS_Collection>${taps.map(({ homes, share, bath, length }, i) => [[/<Rat_em_e>[^<]*</, `<Rat_em_e>${share}<`], [/<nb_lgt_gr_em_e>1</, `<nb_lgt_gr_em_e>${homes}<`], [/<app_ecs>1</, `<app_ecs>${bath}<`],
      [/<l_vc_2nd_e>8</, `<l_vc_2nd_e>${length}<`], ['<delta_lvc>', `<Id_Dist_Primaire>${i + 1}</Id_Dist_Primaire><delta_lvc>`]].reduce((own, [from, to]) => replaced(own, from, to), one)).join('')}</Emetteur_ECS_Collection>`
  })
  const branches = [20, 21].map((generation, i) => `<Distribution_Intergroupe_ECS>${leaves({ Index: i + 1, Type_Reseau_Intergroupe_ECS: 0, Id_Gen: generation })}</Distribution_Intergroupe_ECS>`).join('')
  xml = replaced(xml, '<Distribution_Intergroupe_Chaud_Collection>', `<Distribution_Intergroupe_ECS_Collection>${branches}</Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_Chaud_Collection>`)
  const large = replaced(replaced(waterOf(1, second), '<Index>20<', '<Index>21<'), '<V_tot>180<', '<V_tot>270<'), small = replaced(waterOf(2, first), '<V_tot>180<', '<V_tot>150<')
  return replaced(xml, /<Generation><Index>20<.*?<\/Generation>/s, () => small + large)
}
const loopOf = (changes = {}) => `<Distribution_Intergroupe_ECS>${leaves({ Index: 1, Type_Reseau_Intergroupe_ECS: 1, l_vc_prim_bcl_e: 60, l_hvc_prim_bcl_e: 10, l_vc_prim_trac_e: 5, l_hvc_prim_trac_e: 5,
  u_prim_e: 0.2, Is_Rechauf_Bcl_e: 0, type_gest_circ_e: 0, p_circ_prim_e: 40, Id_Gen: 20, ...changes })}</Distribution_Intergroupe_ECS>`
/** Four flats of 100 m² on one loop and two shared tanks of 180 L, which gas heats outside the heated volume. */
export function looped({ changes, outside = true, gas = outside } = {}) {
  let xml = replaced(study(4, { usage: 2 }), '<Distribution_Intergroupe_Chaud_Collection>',
    `<Distribution_Intergroupe_ECS_Collection>${loopOf(changes)}</Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_Chaud_Collection>`)
  xml = replaced(xml, /<delta_lvc>/g, '<Id_Dist_Primaire>1</Id_Dist_Primaire><delta_lvc>')
  return replaced(xml, /<Generation><Index>20<.*?<\/Generation>/s, text => {
    let own = replaced(text, '<nb_assembl>4<', '<nb_assembl>2<')
    if (outside) own = replaced(own, '<Pos_Gen>1<', '<Pos_Gen>0<')
    return gas ? replaced(own, /Source_Ballon_Base_Thermodynamique_Elec>/g, 'Source_Ballon_Base_Combustion>') : own
  })
}
export const component = (declaration, id) => declaration.installation.components.find(item => item.id === id)
export const run = declaration => simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh', 'finalEnergy', 'cep', 'cepNr'], hours: 'all' })

/** A table of `rows` by `columns` with these values, written as [row, column, value] from zero. */
export const table = (rows, columns, ...values) => Array.from({ length: rows }, (_, i) => Array.from({ length: columns }, (_, j) => values.find(([row, column]) => row === i && column === j)?.[2] ?? 0).join(' ')).join(' ;')

const unitOf = (index, heating, cooling, branch) => `<Emetteur>${leaves({ Index: index, Name: 'MARKER-unit', Is_emetteur_chaud: 1, Is_emetteur_froid: 1, Per_dos: 0, Carac_Haut_Plafond: 0,
  Typologie_Emetteur_Chaud: 1, Classe_Variation_Spatiale_Chaud: 3, Statut_Variation_Temporelle_Chaud: 0, Delta_Temp_vt_ch: 0.5, detection_presence: 0, Rat_s_ch: heating, Rat_t_ch: 1,
  Typologie_Emetteur_Froid: 1, Classe_Variation_Spatiale_Froid: 2, Statut_Variation_Temporelle_Froid: 1, Delta_Temp_vt_fr: -0.6, Rat_s_fr: cooling, Rat_t_fr: 1, Gest_vcv: 0, P_VCV_gv: 0 })}` +
  `<Distribution_Groupe_Chaud>${leaves({ Type_2nd: 0, Id_Dist_1re: branch })}</Distribution_Groupe_Chaud><Distribution_Groupe_Froid>${leaves({ Type_2nd: 0, Id_Dist_1re: branch })}</Distribution_Groupe_Froid></Emetteur>`
/** Heating: 7 and -7 °C outdoors at 20 °C indoors, both certified. Cooling: 35 °C outdoors and 27 °C indoors, justified. */
const machineOf = (index, count) => `<Generation>${leaves({ Index: index, Id_Bat: 1, Pos_Gen: 0, Type_Priorite: 1, Idraccord_Reseau_Gen: 0, Type_Gestion_Chaud_Gen: 2, Type_Gestion_Froid_Gen: 2 })}` +
  `<Generateur_Collection><Generateur_Thermodynamique_Elec_Autre>${leaves({ Index: 1, Name: 'MARKER-machine', Rdim: count, Cat_Gen: 509, Sys_Thermo: 2,
    Id_Source_Amont_Ch: 1, Statut_Donnee_Ch: 1, Theta_Aval_Air_Exterieur_Air_Recycle: 1, Theta_Amont_Air_Exterieur_Air_Recycle: 2,
    COP: table(5, 5, [3, 3, 4], [3, 1, 2.4]), Pabs_Ch: table(5, 5, [3, 3, 1.5], [3, 1, 1.7]), COR_Ch: table(5, 5, [3, 3, 1], [3, 1, 1]),
    Lim_Theta_Ch: 1, Theta_Max_Av: 32, Theta_Min_Am: -15, Valeur_Declaree_Defaut_Ch: 1, Fonctionnement_Compresseur_Ch: 1, Statut_Fonctionnement_Continu_Ch: 2, Statut_Taux_Ch: 2, Taux_Ch: 0, Typo_Emetteur_Ch: 4,
    Id_Source_Amont_Fr: 1, Statut_Donnee_Fr: 1, Theta_Aval_Air_Exterieur_Air_Recycle_Fr: 1, Theta_Amont_Air_Exterieur_Air_Recycle_Fr: 1,
    EER: table(4, 5, [1, 3, 3.5]), Pabs_Fr: table(4, 5, [1, 3, 1.4]), COR_Fr: table(4, 5, [1, 3, 2]),
    Lim_Theta_Fr: 2, Theta_Max_Am: 46, Theta_Min_Av: 16, Valeur_Declaree_Defaut_Fr: 1, Fonctionnement_Compresseur_Fr: 1, Statut_Fonctionnement_Continu_Fr: 1, LRcontmin_Fr: 0.3, CCP_LRcontmin_Fr: 1.2,
    Statut_Taux_Fr: 2, Typo_Emetteur_Fr: 4 })}</Generateur_Thermodynamique_Elec_Autre></Generateur_Collection>` +
  `<Source_Amont_Collection><Source_Amont>${leaves({ Index: 1, Id_Fl_Amont: 2, Source_Amont_Air: 1, Pvent_Gaine: 0 })}</Source_Amont></Source_Amont_Collection></Generation>`
const heater = (index, share, branch) => emitterOf(index, share, branch).replace('<detection_presence>1<', '<detection_presence>0<')

/** Homes of 100 m² with two units each, 55 and 37 m², and a bathroom of 8 m². The machines are written once, or once for each home. */
export function cooled(count = 1, { bathrooms = true, apart = false, usage = 1 } = {}) {
  const homes = Array.from({ length: count }, (_, i) => i), branch = i => apart ? 2 * i + 1 : 1
  const emitters = homes.flatMap(i => [unitOf(3 * i + 1, bathrooms ? 0.55 / count : 0.6 / count, 0.6 / count, branch(i)), unitOf(3 * i + 2, bathrooms ? 0.37 / count : 0.4 / count, 0.4 / count, branch(i)),
    ...(bathrooms ? [heater(3 * i + 3, 0.08 / count, 50)] : [])]).join('')
  const machines = apart ? homes.map(i => machineOf(i + 1, 1)).join('') : machineOf(1, count)
  const cold = i => `<Distribution_Intergroupe_Froid>${leaves({ Index: branch(i), Lvc_Prim: 0, Lhvc_Prim: 0, Pcirc_Prim_Fr: 0, Id_Gen: apart ? i + 1 : 1 })}</Distribution_Intergroupe_Froid>`
  const machineBranches = apart ? homes : [0]
  let xml = study(count, { usage, equipment: { emitters, generations: machines + (bathrooms ? heatersOf(15, count, 1) : ''),
    branches: machineBranches.map(i => branchOf(branch(i), apart ? i + 1 : 1)).join('') + (bathrooms ? branchOf(50, 15) : '') } })
  xml = replaced(xml, '<Is_Climatise>0<', '<Is_Climatise>1<')
  xml = replaced(xml, '<Type_Pgrm_Ch>2<', '<Type_Pgrm_Fr>3</Type_Pgrm_Fr><Type_Pgrm_Ch>2<')
  return replaced(xml, '</Distribution_Intergroupe_Chaud_Collection>', '</Distribution_Intergroupe_Chaud_Collection><Distribution_Intergroupe_Froid_Collection>' +
    machineBranches.map(cold).join('') + '</Distribution_Intergroupe_Froid_Collection>')
}

/** One emitter of a wood stove with a thermostat (Annexe III Tableaux 83, 85 and 88), on one level or two. */
const stovePart = (index, share, energy, levels) => `<Emetteur>${leaves({ Index: index, Name: 'MARKER-stove', Is_emetteur_chaud: 1, Is_emetteur_froid: 0, Typologie_Emetteur_Chaud: 6, Pem_conv_ch: 0.5,
  Classe_Variation_Spatiale_Chaud: 6, Nombre_niveaux_desservis: levels - 1, Delta_Temp_vs_ch: levels === 2 ? 1.4 : 0.9, Statut_Variation_Temporelle_Chaud: 3, Regulation_Poele_Ou_Insert: 0, Delta_Temp_vt_ch: 2,
  Rat_s_ch: share, Rat_t_ch: energy })}<Distribution_Groupe_Chaud>${leaves({ Type_2nd: 0, Id_Dist_1re: 1 })}</Distribution_Groupe_Chaud></Emetteur>`
/**
 * A house of 100 m² with a wood stove of 6 kW: 50 m² of day rooms around it, 40 m² of other rooms where electric heaters give half the heat, and bathrooms of 10 m².
 * `levels` are those that the file gives the stove in the day rooms and in the other rooms.
 */
export function withStove({ levels = [1, 1], machine = {}, homes = 1, water } = {}) {
  const emitters = stovePart(1, 0.5, 1, levels[0]) + stovePart(2, 0.4, 0.5, levels[1]) + heater(3, 0.4, 2).replace('<Rat_t_ch>1<', '<Rat_t_ch>0.5<') + heater(4, 0.1, 3)
  const stove = `<Generation>${leaves({ Index: 11, Id_Bat: 1, Pos_Gen: 1, Type_Priorite: 1, Idraccord_Reseau_Gen: 0, Type_Gestion_Chaud_Gen: 2 })}<Generateur_Collection><Generateur_Poele_Insert>` +
    `${leaves({ Index: 1, Name: 'MARKER-stove', Rdim: 1, Pngen: 6, Eta_H_sys_N: 80, Pauxvent: 60, TypeCombustibleBois: 1, ...machine })}</Generateur_Poele_Insert></Generateur_Collection></Generation>`
  return study(homes, { water, equipment: { emitters, generations: stove + heatersOf(12, 1, 4) + heatersOf(13, 1, 1), branches: branchOf(1, 11) + branchOf(2, 12) + branchOf(3, 13) } })
}

/** One gas condensing boiler in each home, for heating and hot water without a tank. Efficiencies on the lower heating value. */
export const gasBoiler = { Generateur: 0, Ventilation: 1, Combustible_Gaz: 0, Id_Fou_Gen_1: 4, Pn_gen: 24, Valeur_Certifiee_Defaut_R_pn: 3, R_pn: 97.68, Pint: 7.2,
  Valeur_Certifiee_Defaut_R_Pint: 1, R_Pint: 107.67, Valeur_Mesuree_Defaut_Q_po_30: 1, Q_po_30: 40, Q_veille: 3, Valeur_Mesuree_Defaut_Q_aux_nom: 1, Q_aux_nom: 45, Is_Cogeneration: 0 }
/** The radiators of all homes in one record, with the pipes, flow and pump of all of them, or one record for each home. */
export const circuitOf = { Type_2nd: 1, Lvc: 40, Lhvc: 0, Q2nd_Resid: 0, Id_Et: 0, Gest_2nd_Ch: 3, Mode_Reg_Debit_Ch: 3, Theta_Dep_Dim_Ch: 70, Theta_Ret_Dim_Ch: 0, Delta_Theta_Em_Dim_Ch: 20, Qnom_Ch: 0.3,
  Umoyen_Vc_Ch: 0.5, Umoyen_Hvc_Ch: 0, Gest_Circ_2nd_Ch: 2, Pcirculateur_Ch: 30 }
function radiatorsOf(count, apart, own) {
  const homes = apart ? 1 : count, whole = { ...circuitOf, Lvc: homes * circuitOf.Lvc, Qnom_Ch: homes * circuitOf.Qnom_Ch, Pcirculateur_Ch: homes * circuitOf.Pcirculateur_Ch, ...own }
  const record = index => emitterOf(index, homes / count, 1).replace('<detection_presence>1<', '<detection_presence>0<').replace('<Delta_Temp_vt_ch>0.3<', '<Delta_Temp_vt_ch>0.5<').replace('<Type_2nd>0</Type_2nd>', leaves(whole))
  return Array.from({ length: count / homes }, (_, i) => record(i + 1)).join('')
}
export function heatedByGas(count = 1, { usage = 1, boiler = {}, apart = false, circuit = {} } = {}) {
  const generation = `<Generation>${leaves({ Index: 7, Id_Bat: 1, Pos_Gen: 1, Type_Priorite: 1, Idraccord_Reseau_Gen: 0, Type_Gestion_Chaud_Gen: 2, Theta_Wm_Ecs: 55 })}<Generateur_Collection>` +
    `<Generateur_Combustion>${leaves({ Index: 1, Rdim: count, ...gasBoiler, ...boiler })}</Generateur_Combustion></Generateur_Collection></Generation>`
  let xml = study(count, { usage, water: null, equipment: { emitters: radiatorsOf(count, apart, circuit), generations: generation, branches: branchOf(1, 7) } })
  xml = replaced(xml, /<d_int_2nd_e>/g, '<Id_Dist_Primaire>3</Id_Dist_Primaire><d_int_2nd_e>')
  return replaced(xml, '</Distribution_Intergroupe_Chaud_Collection>', '</Distribution_Intergroupe_Chaud_Collection><Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_ECS>' +
    `${leaves({ Index: 3, Type_Reseau_Intergroupe_ECS: 0, l_vc_prim_bcl_e: 0, Id_Gen: 7 })}</Distribution_Intergroupe_ECS></Distribution_Intergroupe_ECS_Collection>`)
}

/** Two gas boilers of 30 kW that do not condense, for flats of 100 m² with radiators, and two tanks of 300 L. They stand outside the heated volume, in the unheated space with this number, or in none (0). */
export function sharedGas(count = 4, { crossed = true, space = 7, boiler = {}, tank = {}, generation = {}, pipes = {}, loop = {}, circuit = {} } = {}) {
  const machine = { Index: 1, Rdim: 2, ...gasBoiler, Generateur: 0, Pn_gen: 30, R_pn: 93.24, Pint: 9, R_Pint: 107.67, ...boiler }
  const plant = `<Generation>${leaves({ Index: 7, Id_Bat: 0, Id_Et: space, Pos_Gen: 0, Type_Priorite: 2, Idraccord_Reseau_Gen: 1, Type_Gestion_Chaud_Gen: 2, Theta_Wm_Ecs: 55, ...generation })}<Generateur_Collection></Generateur_Collection>` +
    `<Production_Stockage_ECS_Collection><Production_Stockage>${leaves({ Index: 1, Type_prod_stockage: 0, Id_Fou_Sto: 3, nb_assembl: 2, V_tot: 300, UA_S: 1.8, Valeur_Certifiee_Justifiee_Defaut: 2, Theta_Cons: 55, Theta_Max: 95,
      type_gest_th_base: 0, Statut_Delta_Theta_Base: 2, Delta_Theta_base: 2, hech_base: 0, z_reg_base: 3, ...tank })}<Source_Ballon_Base_Collection><Source_Ballon_Base_Combustion>${leaves(machine)}` +
    '</Source_Ballon_Base_Combustion></Source_Ballon_Base_Collection><Source_Ballon_Appoint_Collection></Source_Ballon_Appoint_Collection></Production_Stockage></Production_Stockage_ECS_Collection></Generation>'
  const heating = `<Distribution_Intergroupe_Chaud>${leaves({ Index: 1, Type_Prim: 1, Lvc_Prim: 80, Lhvc_Prim: 10, Id_Gen: 7, Id_Et: space, Umoyen_Vc_Prim_Ch: 0.2, Umoyen_Hvc_Prim_Ch: 0.25, Gest_Circ_Prim_Ch: 1, Pcirc_Prim_Ch: 60, ...pipes })}</Distribution_Intergroupe_Chaud>`
  let xml = study(count, { usage: 2, water: null, equipment: { emitters: radiatorsOf(count, false, circuit), generations: plant, branches: heating } })
  xml = replaced(xml, /<delta_lvc>/g, '<Id_Dist_Primaire>1</Id_Dist_Primaire><delta_lvc>')
  if (!crossed) xml = oneSided(xml)
  return replaced(xml, '<Distribution_Intergroupe_Chaud_Collection>', `<Distribution_Intergroupe_ECS_Collection>${loopOf({ Id_Gen: 7, Id_Et: space, ...loop })}</Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_Chaud_Collection>`)
}
/** The substation of a heat network in place of the boilers of `sharedGas`, among the heated rooms or outside. 40 % of the heat of the network is renewable, unless `share` says otherwise. With null the file does not say it. */
export function onNetwork(count = 4, { substation = {}, share = 0.4, inside = true, ...others } = {}) {
  const name = 'Source_Ballon_Base_Reseau_Fourniture', record = { Index: 1, Name: 'MARKER-network', Rdim: 1, Id_Fou_Gen: 4, Idpriorite_Ch: 1, Idpriorite_Ecs: 1, P_Ess: 64, Reseau_Chaleur: 1, Isolation_Du_Reseau: 2, ...substation }
  const xml = replaced(sharedGas(count, { ...others, tank: { nb_assembl: 1, ...others.tank }, generation: { Pos_Gen: inside ? 1 : 0, ...others.generation } }),
    /<Source_Ballon_Base_Combustion>.*?<\/Source_Ballon_Base_Combustion>/s, `<${name}>${leaves(record)}</${name}>`)
  return share === null ? xml : replaced(xml, '<Zone_Collection>', `<RatENR_rdch>${share}</RatENR_rdch><Zone_Collection>`)
}
/** The same substation without a tank. A hot-water network without pipes leads the taps to it. Without `linked` they name one that is not in the file. */
export function onNetworkWithoutTank(count = 4, { linked = true, water = 60, ...others } = {}) {
  const name = 'Generateur_Reseau_Fourniture', xml = onNetwork(count, { ...others, generation: { Theta_Wm_Ecs: water, ...others.generation } }), [, record] = xml.match(/<Source_Ballon_Base_Reseau_Fourniture>(.*?)<\/Source_Ballon_Base_Reseau_Fourniture>/s)
  const direct = replaced(replaced(xml, /<Production_Stockage_ECS_Collection>.*?<\/Production_Stockage_ECS_Collection>/s, '<Production_Stockage_ECS_Collection></Production_Stockage_ECS_Collection>'),
    '<Generateur_Collection></Generateur_Collection>', `<Generateur_Collection><${name}>${record}</${name}></Generateur_Collection>`)
  return replaced(direct, /<Distribution_Intergroupe_ECS>.*?<\/Distribution_Intergroupe_ECS>/s, linked ? `<Distribution_Intergroupe_ECS>${leaves({ Index: 1, Type_Reseau_Intergroupe_ECS: 0, Id_Gen: 7 })}</Distribution_Intergroupe_ECS>` : '')
}
/**
 * The rooms of a file of `onNetwork` or `onNetworkWithoutTank` on a second substation of 40 kW, a generation of its own beside the first, which then heats the water alone.
 * `rooms` changes the record of the second substation, `generation` its generation, and `service` is what the first one says that it is for.
 */
export function substationsApart(xml, { rooms = {}, generation = {}, service = 3 } = {}) {
  const place = Number(xml.match(/<Generation><Index>7<.*?<Pos_Gen>(\d)</s)[1]), name = 'Generateur_Reseau_Fourniture'
  const second = `<Generation>${leaves({ Index: 8, Id_Bat: 0, Id_Et: 7, Pos_Gen: place, Type_Priorite: 1, Idraccord_Reseau_Gen: 0, Type_Gestion_Chaud_Gen: 2, ...generation })}<Generateur_Collection><${name}>${
    leaves({ Index: 1, Rdim: 1, Id_Fou_Gen: 1, P_Ess: 40, Reseau_Chaleur: 1, Isolation_Du_Reseau: 3, ...rooms })}</${name}></Generateur_Collection></Generation></Generation_Collection>`
  const divided = replaced(replaced(xml, /<Id_Fou_Gen>4</, `<Id_Fou_Gen>${service}<`), '</Generation_Collection>', second)
  return replaced(divided, /(<Distribution_Intergroupe_Chaud>.*?<Id_Gen>)7</s, (_, before) => before + '8<')
}
/** Two pellet boilers of 30 kW in place of the gas boilers of `sharedGas`. The efficiencies are on the lower heating value. */
export const onWood = (count = 4, { boiler = {}, ...others } = {}) => sharedGas(count, { ...others, boiler: { Generateur: 6, Class_Chaud_Bois: 5, TypeCombustibleBois: 1, Alim_Chaudiere_Bois: 3, Id_Fou_Gen_1: 4,
  Pn_gen: 30, Valeur_Certifiee_Defaut_R_pn: 1, R_pn: 91.8, Pint: 9, Valeur_Certifiee_Defaut_R_Pint: 1, R_Pint: 90.72, Q_po_30: 200, ...boiler } })
const pumpRecord = { Index: 1, Name: 'MARKER-pump', Rdim: 2, Id_Source_Amont: 1, Idpriorite_Ch: 1, Sys_Thermo_ds: 1, Statut_Donnee_Ch: 1, Theta_Aval_Air_Eau_Ch: 1, Theta_Amont_Air_Eau_Ch: 1,
  Performance_Ch: table(5, 5, [1, 3, 4.2]), Pabs_Ch: table(5, 5, [1, 3, 3]), COR_Ch: table(5, 5, [1, 3, 1]), Lim_Theta_Ch: 1, Theta_Max_Av_Ch: 62, Theta_Min_Am_Ch: -18,
  Statut_Donnee_Ecs: 1, Theta_Aval_Air_Eau_Ecs: 1, Theta_Amont_Air_Eau_Ecs: 1, Performance_Ecs: matrix(5, 2, 3.8), Pabs_Ecs: matrix(5, 2, 3.2), COR_Ecs: matrix(5, 2, 1), Lim_Theta_Ecs: 0,
  Statut_Fonct_Part_Ch: 1, Fonctionnement_Compresseur_Ch: 1, Statut_Fonctionnement_Continu_Ch: 2, Statut_Taux_Ch: 0, Taux_Ch: 0.005, Typo_Emetteur_Ch: 2 }
const behind = { boiler: { Type_prod_stockage: 1, z_appoint: 1, z_reg_appoint: 1, hech_appoint: 0.3 }, element: { Type_prod_stockage: 1, z_appoint: 3, z_reg_appoint: 4, hech_appoint: 0.1 } }
/**
 * Two heat pumps of 3 kW electric with one tank of 800 L in place of the boilers of `sharedGas`. `backup` puts something behind them: 'boiler' two gas boilers of 30 kW,
 * and 'element' an electric element of 4 kW in the tank. `heaters` are two electric heaters of 5 kW for the rooms. `rails` is the part of the floor with
 * electric towel rails instead of radiators, of 0.5 kW in each flat, on a generation of their own.
 */
export function sharedPump(count = 4, { backup, heaters, rails, machine = {}, boiler = {}, tank = {}, heater: more = {}, source = {}, ...others } = {}) {
  const second = { Statut_faux: 1, f_aux: 0.5, type_gest_th_appoint: 0, Statut_Delta_Theta_Appoint: 1, Delta_Theta_appoint: 3, ...behind[backup] }
  let xml = sharedGas(count, { ...others, tank: { nb_assembl: 1, V_tot: 800, UA_S: 3.2, hech_base: 0.7, z_reg_base: 2, ...second, ...tank } })
  const gas = /<Source_Ballon_Base_Combustion>(.*?)<\/Source_Ballon_Base_Combustion>/s, [, record] = xml.match(gas), name = 'Source_Ballon_Base_Thermodynamique_Elec_DoubleService'
  xml = replaced(xml, gas, `<${name}>${leaves({ ...pumpRecord, ...machine })}</${name}>`)
  const boilers = '<Source_Ballon_Appoint_Combustion>' + Object.entries({ Idpriorite_Ch: 2, ...boiler }).reduce((text, [field, value]) =>
    text.replace(new RegExp(`<${field}>.*?</${field}>|$`), leaves({ [field]: value })), record) + '</Source_Ballon_Appoint_Combustion>'
  const element = `<Source_Ballon_Appoint_Effet_Joule>${leaves({ Index: 2, Rdim: 1, Pmax: 4, Id_Fou_Gen: 3 })}</Source_Ballon_Appoint_Effet_Joule>`
  if (backup) xml = replaced(xml, '</Source_Ballon_Appoint_Collection>', (backup === 'boiler' ? boilers : element) + '</Source_Ballon_Appoint_Collection>')
  if (heaters) xml = replaced(xml, '<Generateur_Collection>', `<Generateur_Collection><Generateur_Effet_Joule>${leaves({ Index: 3, Rdim: 2, Pmax: 5, Id_Fou_Gen: 1, Idpriorite_Ch: 2, ...more })}</Generateur_Effet_Joule>`)
  if (rails) {
    xml = replaced(replaced(xml, '<Rat_s_ch>1<', `<Rat_s_ch>${1 - rails}<`), '</Emetteur_Collection>', heater(2, rails, 2) + '</Emetteur_Collection>')
    xml = replaced(replaced(xml, '</Generation_Collection>', heatersOf(8, 1, 0.5 * count) + '</Generation_Collection>'), '</Distribution_Intergroupe_Chaud_Collection>', branchOf(2, 8) + '</Distribution_Intergroupe_Chaud_Collection>')
  }
  return replaced(xml, '</Production_Stockage_ECS_Collection>', '</Production_Stockage_ECS_Collection><Source_Amont_Collection><Source_Amont>' +
    `${leaves({ Index: 1, Id_Fl_Amont: 2, Source_Amont_Air: 1, ...source })}</Source_Amont></Source_Amont_Collection>`)
}
/** The plant of the first file also serves the flats of the second, after both became one file. */
export const onFirstPlant = xml => [/<Generation><Index>107<.*?<\/Generation>/s, /<Distribution_Intergroupe_ECS><Index>101<.*?<\/Distribution_Intergroupe_ECS>/s, /<Distribution_Intergroupe_Chaud><Index>101<.*?<\/Distribution_Intergroupe_Chaud>/s]
  .reduce((text, own) => replaced(text, own, ''), replaced(xml, /<(Id_Dist_1re|Id_Dist_Primaire)>101</g, '<$1>1<'))
/** The plants of the later files go, and their flats hang on that of the `first`. The generations and networks of a file start from 0, 100 or 200. */
export const onPlantOf = (xml, first, ...later) => later.reduce((text, from) => ['Generation><Index>' + (from + 7), 'Distribution_Intergroupe_ECS><Index>' + (from + 1), 'Distribution_Intergroupe_Chaud><Index>' + (from + 1)]
  .reduce((all, start) => replaced(all, new RegExp(`<${start}<.*?</${start.split('>')[0]}>`, 's'), ''), replaced(text, new RegExp(`<(Id_Dist_1re|Id_Dist_Primaire)>${from + 1}<`, 'g'), `<$1>${first + 1}<`)), xml)
/** Two such files as two zones on the plant of the first. */
export const onOneBoiler = (first, second) => onFirstPlant(joined(first, second))
const oneSided = xml => replaced(replaced(xml, '<Is_Traversant>1<', '<Is_Traversant>0<'), '<Delta_trav_surv>1<', '<Delta_trav_surv>0<')

/** Flats of 100 m² with electric heaters and a water heater each, which the file ties to their taps. Without `crossed` they have openings on one side only. */
export function tied(count, { crossed = true, ...options } = {}) {
  let xml = replaced(study(count, { usage: 2, ...options }), /<delta_lvc>/g, '<Id_Dist_Primaire>1</Id_Dist_Primaire><delta_lvc>')
  if (!crossed) xml = oneSided(xml)
  return replaced(xml, '<Distribution_Intergroupe_Chaud_Collection>', '<Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_ECS>' +
    `${leaves({ Index: 1, Type_Reseau_Intergroupe_ECS: 0, Id_Gen: 20 })}</Distribution_Intergroupe_ECS></Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_Chaud_Collection>`)
}
const inside = (xml, name) => xml.match(new RegExp(`<${name}>(.*)</${name}>`, 's'))[1]
/** The second file with other numbers for its generations and networks, and the first with those of the second beside its own. */
function besideEachOther(first, second) {
  const own = replaced(second, /<Generation><Index>\d+<|<Distribution_Intergroupe_(?:Chaud|ECS)><Index>\d+<|<(?:Id_Gen|Id_Dist_1re|Id_Dist_Primaire)>\d+</g, text => text.replace(/\d+(?=<$)/, number => String(100 + Number(number))))
  const collections = ['Generation_Collection', 'Distribution_Intergroupe_Chaud_Collection', 'Distribution_Intergroupe_ECS_Collection']
  return { own, xml: collections.reduce((text, name) => replaced(text, `</${name}>`, () => inside(own, name) + `</${name}>`), first) }
}
/** Two such files as one building with a zone from each. The generations and networks of the second get numbers of their own. */
export function joined(first, second) {
  const { own, xml } = besideEachOther(first, second)
  return replaced(xml, '</Zone_Collection>', () => replaced(inside(own, 'Zone_Collection'), '<Zone><Index>1<', '<Zone><Index>2<') + '</Zone_Collection>')
}
/** Two such files as two buildings of one file. */
export function inTwoBuildings(first, second) {
  const { own, xml } = besideEachOther(first, second.replace(/<Id_Bat>1</g, '<Id_Bat>2<'))
  return replaced(xml, '</Batiment_Collection>', () => replaced(inside(own, 'Batiment_Collection'), /<Index>1</, '<Index>2<') + '</Batiment_Collection>')
}
/** Two files of `tied` homes as two zones. Each names its extract unit, or both that of the first. */
export function inTwoZones(first, second, unit = false) {
  const linked = (xml, index) => replaced(xml, /<Qv_rep_pointe>/g, `<Id_Systeme_Mecanique>${index}</Id_Systeme_Mecanique><Qv_rep_pointe>`)
  return joined(linked(first, 1), replaced(linked(second, unit ? 1 : 2), '<Ventilation_Mecanique><Index>1<', '<Ventilation_Mecanique><Index>2<'))
}
/**
 * Two files of `tied` homes as one zone with a group from each. Each group has its own tanks and its own extract unit, or both take theirs from the first
 * file: `tanks` is then the number of tanks behind the taps of both, and `unit` holds for the outlets of both.
 */
export function together(first, second, { tanks, unit = false } = {}) {
  const renumbered = inTwoZones(first, second, unit), [, one, two] = renumbered.match(/(<Zone>.*?<\/Zone>)(<Zone>.*?<\/Zone>)/s)
  const inside = (xml, name) => xml.match(new RegExp(`<${name}>(.*)</${name}>`, 's'))[1], homes = xml => Number(inside(xml, 'NB_logement'))
  let zone = replaced(one, '</Groupe_Collection>', () => inside(two, 'Groupe_Collection').replace('<Index>1<', '<Index>2<') + '</Groupe_Collection>')
  zone = replaced(zone, /<NB_logement>\d+</, `<NB_logement>${homes(one) + homes(two)}<`)
  if (!unit) zone = replaced(zone, '</Ventilation_Mecanique_Collection>', () => inside(two, 'Ventilation_Mecanique_Collection') + '</Ventilation_Mecanique_Collection>')
  const other = renumbered.replace(one + two, () => zone)
  if (tanks === undefined) return other
  return replaced(replaced(replaced(other, /<Id_Dist_Primaire>101</g, '<Id_Dist_Primaire>1<'), /<Generation><Index>120<.*?<\/Generation>/s, ''), /<nb_assembl>\d+</, `<nb_assembl>${tanks}<`)
}
/**
 * Five invented flats in two zones: air crosses the two of the first, 200 m², and not the three of the second, 300 m².
 * `dh` are the DH that the file prints for the zones, each with its ceiling. `change` alters the description of a zone.
 */
export function flatsInTwoParts({ dh = [[1046, 1250], [1186, 1250]], change = [text => text, text => text], results = {} } = {}) {
  const summer = dh.map(([value, max], i) => `<Sortie_Zone_D><Index>${i + 1}</Index><Sortie_Groupe_D_Collection><Sortie_Groupe_D>${leaves({ Index: 1,
    ...(value === undefined ? {} : { O_NbDegresHeures: value }), ...(max === undefined ? {} : { O_NbDegresHeures_max: max }) })}</Sortie_Groupe_D></Sortie_Groupe_D_Collection></Sortie_Zone_D>`).join('')
  return replaced(joined(change[0](tied(2)), change[1](tied(3, { crossed: false }))), '</Sortie_Projet>', () => '<Sortie_Batiment_C_Collection><Sortie_Batiment_C>' +
    `${leaves({ Index: 1, O_Cep_annuel: 60, O_Cep_Max: 85, O_Cep_nr_annuel: 60, O_Cep_nr_Max: 70, ...results })}</Sortie_Batiment_C></Sortie_Batiment_C_Collection>` +
    `<Sortie_Batiment_D_Collection><Sortie_Batiment_D><Index>1</Index><Sortie_Zone_D_Collection>${summer}</Sortie_Zone_D_Collection></Sortie_Batiment_D></Sortie_Batiment_D_Collection></Sortie_Projet>`)
}
/** Invented flats in one zone with a group of each number of `homes`, on one plant. The windows of the later groups lose more. `dh` are the DH that the file prints for them. */
export function flatsInGroups({ homes = [2, 3], dh = [[700, 1250], [900, 1250]], change = [text => text, text => text] } = {}) {
  const [a, b, ...more] = homes, inside = (xml, name) => xml.match(new RegExp(`<${name}>(.*)</${name}>`, 's'))[1], airy = xml => replaced(xml, /<Uk>0.2</g, '<Uk>0.5<')
  let xml = onFirstPlant(together(change[0](sharedPump(a)), change[1](airy(sharedPump(b)))))
  for (const [i, count] of more.entries()) {
    const own = replaced(inside(airy(sharedPump(count)), 'Groupe_Collection'), '<Index>1<', `<Index>${i + 3}<`)
    xml = replaced(replaced(xml, '</Groupe_Collection>', () => own.replace(/<Qv_rep_pointe>/g, '<Id_Systeme_Mecanique>1</Id_Systeme_Mecanique><Qv_rep_pointe>') + '</Groupe_Collection>'), /<NB_logement>(\d+)</, (_, before) => `<NB_logement>${Number(before) + count}<`)
  }
  const summer = dh.map(([value, max], i) => `<Sortie_Groupe_D>${leaves({ Index: i + 1, O_NbDegresHeures: value, O_NbDegresHeures_max: max })}</Sortie_Groupe_D>`).join('')
  return replaced(xml, '</Sortie_Projet>', () => `<Sortie_Batiment_C_Collection><Sortie_Batiment_C>${leaves({ Index: 1, O_Cep_annuel: 60, O_Cep_Max: 85, O_Cep_nr_annuel: 60, O_Cep_nr_Max: 70 })}</Sortie_Batiment_C></Sortie_Batiment_C_Collection>` +
    `<Sortie_Batiment_D_Collection><Sortie_Batiment_D><Index>1</Index><Sortie_Zone_D_Collection><Sortie_Zone_D><Index>1</Index><Sortie_Groupe_D_Collection>${summer}</Sortie_Groupe_D_Collection></Sortie_Zone_D></Sortie_Zone_D_Collection></Sortie_Batiment_D></Sortie_Batiment_D_Collection></Sortie_Projet>`)
}
/** The shutters of a zone close by themselves, and the file does not say when. */
export const automatic = xml => replaced(xml, /<Choix_PM_GPM>2</g, '<Choix_PM_GPM>1<')
/** The file says nothing of how the air of a zone is extracted: its summer cannot be calculated. */
export const unventilated = xml => replaced(xml, /<Bouche_Conduit>.*?<\/Bouche_Conduit>/gs, '')

/** Solar panels on the building: 40 of 400 W behind one inverter of 12 kW. `more` are other inverters. */
export function withPanels(xml, { inverter = {}, panel = {}, inside = '', more = '' } = {}) {
  const collection = `<PV_install_Collection><PV_install><Index>1</Index><Onduleur_PV_Collection><Onduleur_PV>${leaves({ Index: 1, Type_CourbeRend: 1, n_EU: 0.97, ValeurRefCourbe: '0 0 0 0 0 0 0', Valeur_Declaree_Defaut_Pac_Onduleur: 1, Pac_Onduleur: 12000, ...inverter })}` +
    `<Capteur_PV_Collection><Capteur_PV>${leaves({ Index: 1, Nb_capteurs_PV: 40, Type_Techno_Capteur: 0, Valeur_Declaree_Defaut: 1, Pc: 400, Mu: 0.0035, NOCT: 45, Type_Confinement: 0, Alpha: 90, Beta: 10, S: 1.9, ...panel })}` +
    `<Masque_Collection>${inside}</Masque_Collection></Capteur_PV></Capteur_PV_Collection></Onduleur_PV>${more}</Onduleur_PV_Collection></PV_install></PV_install_Collection>`
  return replaced(xml, '</Batiment>', collection + '</Batiment>')
}

/** The first water heater of a file as an electric tank of 2 kW, with changed fields. */
export function electricTank(xml, fields = {}) {
  const tank = xml.match(/<Production_Stockage>.*?<\/Production_Stockage>/s)[0]
  let own = tank.replace(/<Source_Ballon_Base_Collection>.*<\/Source_Ballon_Appoint_Collection>/s, '<Source_Ballon_Base_Collection><Source_Ballon_Base_Effet_Joule>' +
    '<Index>1</Index><Rdim>1</Rdim><Id_Fou_Gen>3</Id_Fou_Gen><Pmax>2</Pmax></Source_Ballon_Base_Effet_Joule></Source_Ballon_Base_Collection>')
  for (const [name, value] of Object.entries({ Type_prod_stockage: 0, Theta_Max: 70, Delta_Theta_base: 6, hech_base: 0.1, ...fields })) own = replaced(own, new RegExp(`<${name}>[^<]*<`), `<${name}>${value}<`)
  return replaced(xml, tank, () => own)
}

/**
 * Four equal flats of one group with their own records (AMB-372): two with the gas boiler of `gasBoiler`, one with another boiler, and one with an electric
 * heater of 4 kW and an electric tank. With `electric: false` the last one has the other boiler too.
 */
export function unlikeFlats({ boiler = {}, tank = {}, pipes = 8, electric = true } = {}) {
  let xml = replaced(heatedByGas(4, { usage: 2, apart: true }), /<l_vc_2nd_e>8</g, `<l_vc_2nd_e>${pipes}<`), place = 0
  const [first] = xml.match(/<Generation>.*?<\/Generation>/s), another = replaced(first, /<Index>7</, '<Index>8<')
  const changed = Object.entries({ Rdim: electric ? 1 : 2, ...boiler }).reduce((text, [name, value]) => replaced(text, new RegExp(`<${name}>[^<]*<`), `<${name}>${value}<`), another)
  xml = replaced(xml, first, replaced(first, '<Rdim>4<', '<Rdim>2<') + changed + (electric ? heatersOf(9, 1, 4) + waterOf(1, outdoor) : ''))
  if (electric) xml = electricTank(xml, tank)
  const last = electric ? 5 : 4
  xml = xml.replace(/<Id_Dist_Primaire>3</g, () => `<Id_Dist_Primaire>${[3, 3, 4, last][place++]}<`)
  place = 0
  xml = xml.replace(/<Emetteur>.*?<\/Emetteur>/gs, text => [text, text, text.replace('<Id_Dist_1re>1<', '<Id_Dist_1re>2<'),
    electric ? emitterOf(4, 0.25, 3).replace('<detection_presence>1<', '<detection_presence>0<') : text.replace('<Id_Dist_1re>1<', '<Id_Dist_1re>2<')][place++])
  xml = replaced(xml, '</Distribution_Intergroupe_Chaud_Collection>', branchOf(2, 8) + (electric ? branchOf(3, 9) : '') + '</Distribution_Intergroupe_Chaud_Collection>')
  const water = (index, generation) => `<Distribution_Intergroupe_ECS>${leaves({ Index: index, Type_Reseau_Intergroupe_ECS: 0, l_vc_prim_bcl_e: 0, Id_Gen: generation })}</Distribution_Intergroupe_ECS>`
  return replaced(xml, '</Distribution_Intergroupe_ECS_Collection>', water(4, 8) + (electric ? water(5, 20) : '') + '</Distribution_Intergroupe_ECS_Collection>')
}

const extractRecord = { Index: 1, Rdim: 1, Id_Source_Amont: 1, Sys_Thermo_ds: 6, Idpriorite_Ch: 1, Statut_Donnee_Ch: 1, Theta_Aval_Air_Extrait_Eau_Ch: 2, Theta_Amont_Air_Extrait_Eau_Ch: 1,
  Performance_Ch: table(5, 5, [1, 3, 3.6], [2, 3, 3]), Pabs_Ch: table(5, 5, [1, 3, 1.5], [2, 3, 1.6]), COR_Ch: table(5, 5, [1, 3, 1], [2, 3, 2]), Lim_Theta_Ch: 0,
  Statut_Donnee_Ecs: 1, Theta_Aval_Air_Extrait_Eau_Ecs: 1, Theta_Amont_Air_Extrait_Eau_Ecs: 1, Performance_Ecs: table(7, 6, [4, 3, 2.9]), Pabs_Ecs: table(7, 6, [4, 3, 0.8]), COR_Ecs: table(7, 6, [4, 3, 1]), Lim_Theta_Ecs: 0,
  Statut_Fonct_Part_Ch: 1, Fonctionnement_Compresseur_Ch: 1, Statut_Fonctionnement_Continu_Ch: 0, LRcontmin_Ch: 0.3, CCP_LRcontmin_Ch: 1.2, Statut_Taux_Ch: 1, Taux_Ch: 0.01, Typo_Emetteur_Ch: 2 }
/** The same file with a heat pump on extracted air, on the extraction of the homes, in place of one on outdoor air. */
export function onExtract(xml, { machine = {}, air = {} } = {}) {
  const name = 'T5_Nibe_PAC_AirExtrait_Eau', of = /<Source_Ballon_Base_Thermodynamique_Elec_DoubleService>.*?<\/Source_Ballon_Base_Thermodynamique_Elec_DoubleService>/gs
  const changed = replaced(replaced(xml, of, `<${name}>${leaves({ ...extractRecord, ...machine })}</${name}>`), /<Source_Amont><Index>1<.*?<\/Source_Amont>/gs,
    `<Source_Amont>${leaves({ Index: 1, Id_Fl_Amont: 2, Source_Amont_Air: 3, Id_SF_Extraction: 1, Tair_Lim: -99, ...air })}</Source_Amont>`)
  return changed.includes('<R_rep>') ? changed : replaced(changed, /<Classe_Etancheite>/g, '<R_rep>0.6</R_rep><Classe_Etancheite>')
}
/** Flats with a heat pump and a tank each. */
const ownPlant = count => ({ tank: { nb_assembl: count }, generation: { Id_Bat: 1, Pos_Gen: 1, Id_Et: 0 }, pipes: { Type_Prim: 0, Lvc_Prim: 0, Lhvc_Prim: 0, Pcirc_Prim_Ch: 0 }, loop: { Type_Reseau_Intergroupe_ECS: 0 }, machine: { Rdim: 1 } })
export const extractPumps = (count, tanks = count, options = {}) => sharedPump(count, { ...ownPlant(tanks), ...options })
