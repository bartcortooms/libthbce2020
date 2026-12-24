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
export const kindName = (kind: OpeningKind) =>
  ({
    window: L('Fenêtre', 'Window'),
    bay: L('Baie coulissante', 'Sliding door'),
    door: L('Porte d’entrée', 'Entrance door')
  })[kind]
