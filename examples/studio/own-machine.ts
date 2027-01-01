// What a house of the visitor says of the products that are asked about under their setting: the heat pump on outdoor air here,
// and the one on the ground in own-ground.ts.
import {
  exchangerKeys,
  exchangerQuestions,
  exchangerValues,
  type ExchangerAnswers,
  type ExchangerKey
} from './exchanger.ts'
import { groundQuestions } from './ground-values.ts'
import { isDescribed } from './house-kind.ts'
import { machineKeys, machineQuestions, machineValues, type MachineAnswers, type MachineKey } from './machine-values.ts'
import { groundOf } from './own-ground.ts'
import { describedBy, type Answer } from './own.ts'
import type { Inputs } from './types.ts'

export interface MachineHere {
  values: MachineAnswers
  /** What is asked here, in order. Nothing in the example, which is known in full. */
  keys: MachineKey[]
  /** Of these, how many the visitor gave. */
  given: number
}
/** The heat pump on outdoor air of this house. Another house than one of the visitor has what is assumed. */
export function machineOf(inputs: Inputs): MachineHere {
  const { heat, water } = inputs
  if (!isDescribed(inputs)) return { values: machineValues({}, heat), keys: [], given: 0 }
  const { own } = describedBy(inputs),
    keys = own.example ? [] : machineKeys(heat, water === 'same', own)
  return { values: machineValues(own, heat), keys, given: keys.filter(key => own[key] !== undefined).length }
}
export interface ExchangerHere {
  values: ExchangerAnswers
  keys: ExchangerKey[]
  given: number
}
/** The exchanger of the ventilation of this house, in the same way. */
export function exchangerOf(inputs: Inputs): ExchangerHere {
  if (!isDescribed(inputs)) return { values: exchangerValues({}), keys: [], given: 0 }
  const { own } = describedBy(inputs),
    keys = own.example ? [] : exchangerKeys(inputs.vent, own)
  return { values: exchangerValues(own), keys, given: keys.filter(key => own[key] !== undefined).length }
}
/** The answers that are asked under the setting of their product, and counted there. */
export const productQuestions: readonly Answer[] = [...groundQuestions, ...machineQuestions, ...exchangerQuestions]
/** How many of them nobody gave, of those that are asked in this house. */
export const openProducts = (inputs: Inputs) =>
  [groundOf(inputs), machineOf(inputs), exchangerOf(inputs)].reduce(
    (sum, { keys, given }) => sum + keys.length - given,
    0
  )
