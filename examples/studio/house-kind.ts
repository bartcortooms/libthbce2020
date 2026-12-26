// What a house is to the page. A described house is made of answers and a plan, and all of it can be changed. A declaration
// is a text for the calculation, from a file: only that text can be changed. The others are the plain houses of model.ts,
// which old files and links still hold.
import type { Inputs } from './types.ts'

export const isDescribed = (inputs: Pick<Inputs, 'example'> | undefined) => inputs?.example === 'mine'
export const isDeclaration = (inputs: Pick<Inputs, 'example'> | undefined) => inputs?.example === 'custom'
