// Invented flats of a study file with heated floors, or radiators, on outdoor air/water machines that heat only the rooms (AMB-348 to AMB-350).
import { branchOf, circuitOf, emitterOf, heatersOf, joined, leaves, replaced, table, tied } from './rsee-homes.js'

export const floorCircuit = { ...circuitOf, Lvc: 40, Theta_Dep_Dim_Ch: 35, Delta_Theta_Em_Dim_Ch: 5, Qnom_Ch: 0.8, Umoyen_Vc_Ch: 0.24, Gest_Circ_2nd_Ch: 3, Pcirculateur_Ch: 0 }
const machineRecord = { Index: 1, Name: 'MARKER-pump', Rdim: 2, Id_Source_Amont_Ch: 1, Idpriorite_Ch: 1, Sys_Thermo: 1, Statut_Donnee_Ch: 1, Theta_Aval_Air_Eau_Ch: 1, Theta_Amont_Air_Eau_Ch: 1,
  COP: table(5, 5, [1, 3, 4.6]), Pabs_Ch: table(5, 5, [1, 3, 2]), COR_Ch: table(5, 5, [1, 3, 1]), Lim_Theta: 1, Theta_Max_Av: 60, Theta_Min_Am: -20, Valeur_Declaree_Defaut_Ch: 1,
  Statut_Fonct_Part_Ch: 1, Fonctionnement_Compresseur_Ch: 1, Statut_Fonctionnement_Continu_Ch: 2, Statut_Taux_Ch: 0, Taux_Ch: 0.01, Typo_Emetteur_Ch: 3 }

const floorOf = (index, share, circuit) => replaced(replaced(replaced(replaced(replaced(emitterOf(index, share, 31), '<detection_presence>1<', '<detection_presence>0<'), '<Typologie_Emetteur_Chaud>2<', '<Typologie_Emetteur_Chaud>3<'),
  '<Classe_Variation_Spatiale_Chaud>4<', '<Classe_Variation_Spatiale_Chaud>1<'), '<Delta_Temp_vt_ch>0.3<', '<Per_dos>0</Per_dos><Delta_Temp_vt_ch>0.6<'), '<Type_2nd>0</Type_2nd>', leaves(circuit))
const railOf = (index, share) => replaced(replaced(emitterOf(index, share, 32), '<detection_presence>1<', '<detection_presence>0<'), '<Typologie_Emetteur_Chaud>2<', '<Typologie_Emetteur_Chaud>5<')

/**
 * Flats of 100 m², each with its own water heater, on two machines outside the heated volume. `parts` are the parts of the floor with heated floors, one record each,
 * and `rails` that of electric towel rails, on 0.5 kW in each flat.
 */
export function heatedFloors(count = 4, { parts = [1], rails = 0, machine = {}, circuit = {}, pipes = {}, generation = {}, source = {}, crossed = true, change = text => text } = {}) {
  const own = { ...floorCircuit, ...(parts.length === 1 ? { Lvc: count * floorCircuit.Lvc, Qnom_Ch: count * floorCircuit.Qnom_Ch } : {}), ...circuit }
  const pump = `<Generation>${leaves({ Index: 41, Id_Bat: 0, Pos_Gen: 0, Id_Et: 0, Type_Priorite: 2, Idraccord_Reseau_Gen: 0, Type_Gestion_Chaud_Gen: 2, ...generation })}<Generateur_Collection><Generateur_Thermodynamique_Elec_Autre>` +
    `${leaves({ ...machineRecord, ...machine })}</Generateur_Thermodynamique_Elec_Autre></Generateur_Collection><Source_Amont_Collection><Source_Amont>${leaves({ Index: 1, Id_Fl_Amont: 2, Source_Amont_Air: 1, Pvent_Gaine: 0, ...source })}</Source_Amont></Source_Amont_Collection></Generation>`
  const shared = `<Distribution_Intergroupe_Chaud>${leaves({ Index: 31, Type_Prim: 1, Lvc_Prim: 20, Lhvc_Prim: 60, Id_Gen: 41, Id_Et: 0, Umoyen_Vc_Prim_Ch: 0.25, Umoyen_Hvc_Prim_Ch: 0.2, Gest_Circ_Prim_Ch: 2, Pcirc_Prim_Ch: 90, ...pipes })}</Distribution_Intergroupe_Chaud>`
  return tied(count, { crossed, equipment: { emitters: change(parts.map((part, i) => floorOf(i + 1, part, own)).join('') + (rails ? railOf(90, rails) : '')),
    generations: pump + (rails ? heatersOf(42, 1, 0.5 * count) : ''), branches: shared + (rails ? branchOf(32, 42) : '') } })
}

/** Two such files as two zones on the machines of the first, with the pipes of the first between them and all flats. The electric rails keep a generation of each zone. */
export const floorsInTwoZones = (first, second) => [/<Generation><Index>141<.*?<\/Generation>/s, /<Distribution_Intergroupe_Chaud><Index>131<.*?<\/Distribution_Intergroupe_Chaud>/s]
  .reduce((text, own) => replaced(text, own, ''), replaced(joined(first, second), /<Id_Dist_1re>131</g, '<Id_Dist_1re>31<'))
