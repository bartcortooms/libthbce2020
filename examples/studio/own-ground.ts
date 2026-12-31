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
  const { own, floors } = isDescribed(inputs) ? describedBy(inputs) : { own: {}, floors: [0] },
    keys = isGround(inputs.heat) && isDescribed(inputs) && !own.example ? groundKeys(inputs.heat, own, floors[0]) : []
  return { values: groundValues(own), keys, given: keys.filter(key => own[key] !== undefined).length }
}
