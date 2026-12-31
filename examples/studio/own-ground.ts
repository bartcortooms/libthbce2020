// What a house of the visitor says of its heat pump on the ground, for the words of the page and its questions.
import { groundKeys, groundValues, type GroundAnswers, type GroundKey } from './ground-values.ts'
import { isGround } from './ground.ts'
import { isDescribed } from './house-kind.ts'
import { describedBy } from './own.ts'
import type { Inputs } from './types.ts'

export interface GroundHere {
  values: GroundAnswers
  /** What is asked here, in order. Nothing in the example, which is known in full. */
  keys: GroundKey[]
  /** Of these, how many the visitor gave. */
  given: number
}
/** The machine, the probe and the ground of this house. Another house than one of the visitor has what is assumed. */
export function groundOf(inputs: Inputs): GroundHere {
  if (!isDescribed(inputs)) return { values: groundValues({}), keys: [], given: 0 }
  const { own, answers, floors } = describedBy(inputs),
    // The same floors as `fit` lays pipes in: a house on one level has only the first.
    areaM2 = floors[0] + (answers.heatedFloors === 'both' ? (floors[1] ?? 0) : 0),
    keys =
      isGround(inputs.heat) && !own.example
        ? groundKeys(inputs.heat, own, { areaM2, shutters: inputs.shutters !== false })
        : []
  return { values: groundValues(own), keys, given: keys.filter(key => own[key] !== undefined).length }
}
