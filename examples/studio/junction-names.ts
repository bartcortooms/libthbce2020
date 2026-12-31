// The junctions of a house in words, for its picture, its settings and its changes.
import { L } from './i18n.ts'
import type { Seam } from './model.ts'
import type { Junction } from './psi.ts'

/** Where a junction is, in words. Two places can share a name in the picture, where the eye tells them apart. */
export function junctionName(kind: Seam | Junction): string {
  const garage = L('Bord du garage sur le mur', 'Edge of the garage on the wall'),
    sunspace = L('Bord de la véranda sur le mur', 'Edge of the sunspace on the wall'),
    names: Record<Seam | Junction, string> = {
      wallFloor: L('Jonction des murs et du sol', 'Where walls meet the ground floor'),
      wallRoof: L('Jonction des murs et du toit', 'Where walls meet the roof'),
      intermediateFloor: L('Jonction des murs et du plancher d’étage', 'Where walls meet the upper floor'),
      outsideCorner: L('Angle de deux murs', 'Corner of two walls'),
      insideCorner: L('Angle rentrant de deux murs', 'Inside corner of two walls'),
      innerWall: L('Mur intérieur contre la façade', 'Inner wall against the outer wall'),
      ridge: L('Faîtage', 'Ridge of the roof'),
      lowerWallRoof: L('Jonction des murs et du toit bas', 'Where walls meet the lower roof'),
      roofStep: L('Pied du mur de l’étage', 'Foot of the upper wall'),
      atticWallTop: L('Haut du mur vers les combles', 'Top of the wall towards the attic'),
      atticWallFoot: L('Pied du mur vers les combles', 'Foot of the wall towards the attic'),
      garageEdge: garage,
      garageTop: garage,
      garageCeilingEdge: L('Bord du plancher au-dessus du garage', 'Edge of the floor over the garage'),
      sunspaceEdge: sunspace,
      sunspaceTop: sunspace,
      partyWallFloor: L('Mur mitoyen et sol', 'Party wall and ground floor'),
      partyWallRoof: L('Mur mitoyen et toit', 'Party wall and roof'),
      partyWallCorner: L('Mur mitoyen et façade', 'Party wall and outer wall'),
      partyWallRecess: L('Mur mitoyen et façade en retrait', 'Party wall and a recessed outer wall'),
      partyWallStep: L('Mur mitoyen qui dépasse la voisine', 'Party wall that goes on past the house next door')
    }
  return names[kind]
}
