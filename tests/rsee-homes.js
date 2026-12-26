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

/** One invented home, or `count` of them written as one zone and one group: with electric heaters or with the given `equipment`. */
export function study(count = 1, { usage = 1, water = outdoor, apart = false, equipment } = {}) {
  let xml = syntheticRsee({ buildings: [{ exact: true, energy: true, dwellings: count, usage }] })
  const homes = Array.from({ length: count }, (_, i) => i + 1), fill = (name, inside) => { xml = replaced(xml, new RegExp(`<${name}>.*</${name}>`, 's'), `<${name}>${inside}</${name}>`) }
  const each = (name, share = text => text) => { xml = replaced(xml, new RegExp(`<${name}>.*?</${name}>`, 's'), text => homes.map(() => share(text)).join('')) }
  const { emitters, generations, branches } = equipment ?? electric(count, homes, apart)
  fill('Emetteur_Collection', emitters)
  fill('Generation_Collection', generations + waterOf(count, water))
  fill('Distribution_Intergroupe_Chaud_Collection', branches)
  xml = replaced(xml, /<(SHAB|V|Ak|Ab|Ll|Qv_occ_BBIO|Pvent_base_rep|Pvent_pointe_rep)>([\d.]+)</g, (_, name, value) => `<${name}>${count * value}<`)
  each('Emetteur_ECS', text => text.replace('<Rat_em_e>1<', `<Rat_em_e>${1 / count}<`))
  if (usage === 2) xml = replaced(xml, /<Rat_em_e>/g, '<nb_lgt_gr_em_e>1</nb_lgt_gr_em_e><Rat_em_e>')
  xml = replaced(xml, '<Qv_rep_base>', '<R_rep>0.6</R_rep><Qv_rep_base>')
  each('Bouche_Conduit')
  return replaced(xml, /(<Entree_Air_Collection>)(.*?)(<\/Entree_Air_Collection>)/s, (_, start, inlets, end) => start + inlets.repeat(count) + end)
}
export const component = (declaration, id) => declaration.installation.components.find(item => item.id === id)
export const run = declaration => simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh', 'finalEnergy', 'cep', 'cepNr'], hours: 'all' })
