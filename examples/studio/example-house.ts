// The house that the page opens with. It is invented: a good and ordinary new house, described like one's own with every
// answer given, so that its plan, its questions and its settings can all be changed. A mark in the description says that it
// is the example. The plain house of before stays in model.ts, for the files and links that hold it.
import { describedInputs } from './model.ts'
import { decisions, describedBy, read, write } from './own.ts'
import type { Own } from './own.ts'
import { isDescribed } from './house-kind.ts'
import type { Inputs } from './types.ts'

/** Over the two large windows: how far it stands out, and how far above them, in cm. */
const overhang = 'o120-20'
const plan =
  'e980k.n680k.w980k.s680k_w35_c1-0-600-350.h250.f.n' +
  `_gb0-120-300-215-0${overhang}.b0-560-240-215-0${overhang}.w2-400-120-125-90.d0-840-90-215-0.w3-250-120-125-90` +
  '_tw0-100-120-125-90.w0-430-120-125-90.w0-760-120-125-90.w1-300-100-125-90.w2-600-60-75-140.w3-300-100-125-90'
const own: Own = {
  example: true,
  place: '37',
  altitude: 'low',
  noise: 'BR1',
  storeys: 'two',
  roof: 'attic',
  wet: 'one',
  recharge: 'any',
  heatedFloors: 'slab',
  buffer: 'none',
  frontBeside: 'open',
  rightBeside: 'open',
  backBeside: 'open',
  leftBeside: 'open',
  pitch: 35,
  ceiling: 2.5,
  area: 105,
  front: 0,
  rooms: 5,
  living: 40,
  plan,
  decided: [...decisions]
}
/** Choices of the page for a careful new house, none of them extreme. The large windows slide and the others are casements. */
export const example: Readonly<Inputs> = Object.freeze({
  ...describedInputs(own),
  wall: 0.15,
  glass: 1.25,
  protectedU: 1.06,
  roof: 0.11,
  q4: 0.5,
  inertia: 4,
  shutters: 'motor',
  wallColour: 'CLAIR',
  open: 40,
  side: 80,
  fans: 'both',
  solar: true
})
/** Whether a house is the example, as it opens or changed since. */
export const isExample = (inputs: Inputs | undefined) =>
  inputs !== undefined && isDescribed(inputs) && describedBy(inputs).own.example === true
/** The same house as one of the visitor. */
export const asOwn = (inputs: Inputs): Inputs => ({
  ...inputs,
  own: write({ ...read(inputs.own), example: undefined })
})
