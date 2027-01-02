// What a house is to the page. A described house is made of answers and a plan, and all of it can be changed. A declaration
// is a text for the calculation, from a file: only that text can be changed. Offices are made of nine settings. The others are the plain houses of model.ts,
// which old files and links still hold.
import type { Inputs } from './types.ts'

export const isDescribed = (inputs: Pick<Inputs, 'example'> | undefined) => inputs?.example === 'mine'
export const isDeclaration = (inputs: Pick<Inputs, 'example'> | undefined) => inputs?.example === 'custom'
/** Offices made of nine settings: see office-house.ts. */
export const isOffices = (inputs: Pick<Inputs, 'example'> | undefined) => inputs?.example === 'offices'
/** The name of their declaration, by which the calculation knows that the page declared them, and their ceilings with them. */
export const describedOffices = 'described-offices'
