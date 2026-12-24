// The names of what stands on a plan, as a visitor says them.
import { L } from './i18n.ts'
import { inner, sideOf } from './plan-house.ts'
import type { Floor, OpeningKind } from './plan-house.ts'

export const wallName = (floor: Pick<Floor, 'pts'>, i: number) =>
  ({
    front: L('Mur du devant', 'Front wall'),
    back: L('Mur de derrière', 'Back wall'),
    right: L('Mur de droite', 'Right wall'),
    left: L('Mur de gauche', 'Left wall')
  })[sideOf(floor, i)] + (inner(floor, i) ? L(', en retrait', ', set back') : '')
/** Where an opening stands: on its wall, or in the slope over it. */
export const spotName = (floor: Pick<Floor, 'pts'>, i: number, kind: OpeningKind) =>
  kind === 'roof'
    ? {
        front: L('Pente du devant', 'Front slope'),
        back: L('Pente de derrière', 'Back slope'),
        right: L('Pente de droite', 'Right slope'),
        left: L('Pente de gauche', 'Left slope')
      }[sideOf(floor, i)]
    : wallName(floor, i)
export const kindName = (kind: OpeningKind) =>
  ({
    window: L('Fenêtre', 'Window'),
    bay: L('Baie coulissante', 'Sliding door'),
    roof: L('Fenêtre de toit', 'Roof window'),
    door: L('Porte d’entrée', 'Entrance door')
  })[kind]
