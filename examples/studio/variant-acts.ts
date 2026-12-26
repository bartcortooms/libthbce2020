// What can be done with the variants of the house on screen: keep one, look at another, put two together, or make one of
// them the house. What a variant is stands in variants.ts.
import { asOwn, isExample } from './example-house.ts'
import { adopt, asItStands, newId, onScreen } from './house-list.ts'
import { draw, finish, keepTrial, ownYear, state, stop } from './store.ts'
import { changesBetween } from './changes.ts'
import { differenceOf, fitted, itself, mostVariants, settled, together } from './variants.ts'
import { recall } from './worker.ts'
import type { Base, Variant } from './types.ts'

/** The variants as they are now, the one on screen included. */
export const variantsNow = (): readonly Variant[] => settled(state).variants ?? []
/** The house itself, whatever is on screen of it. */
export const houseItself = () => itself({ ...state, run: ownYear() })
/** The house on screen has changes that are in none of its variants yet. */
export const isLoose = () =>
  state.variant === undefined && changesBetween(houseItself().inputs, state.inputs).length > 0
/** The envelope of a study is what its author declared: it has no settings to vary. */
export const canVary = () => !onScreen().study
export const isFull = () => variantsNow().length >= mostVariants

/** Puts another state of the same house on screen. `from` is what it is compared with. */
function put(
  { inputs, files }: Base,
  from: Base | undefined,
  variant: number | undefined,
  variants: readonly Variant[]
) {
  stop()
  Object.assign(state, {
    inputs,
    files,
    // The picture that is there stays until its own year is known.
    run: recall(inputs) ?? state.run,
    start: from,
    trial: undefined,
    variants,
    variant,
    side: 'after',
    delta: false,
    panel: '',
    busy: false,
    error: '',
    notice: '',
    told: undefined
  })
  finish()
}
/** The changes on screen become a variant, which stays on screen. Changes that belong to one already stay in it. */
export function keepVariant() {
  keepTrial()
  if (!isLoose()) return
  const house = houseItself(),
    { inputs, files } = state,
    made: Variant = {
      id: newId(),
      ...differenceOf(house.inputs, inputs),
      ...(files === house.files ? {} : { files })
    }
  Object.assign(state, { start: house, variants: [...variantsNow(), made], variant: made.id })
  finish()
}
/** Looks at a variant, or at the house itself without a number. Changes that nobody kept yet are kept: nothing is lost by looking. */
export function showVariant(id?: number) {
  if (id === state.variant && !(id === undefined && isLoose())) return draw()
  keepVariant()
  const house = houseItself(),
    variants = variantsNow(),
    next = variants.find(item => item.id === id)
  if (!next) return put(house, undefined, undefined, variants)
  const made = fitted(house, next)
  if (!made.why) put(made, house, id, variants)
}
/** A variant that changes nothing yet: whatever is changed next is part of it. */
export function newVariant() {
  keepVariant()
  if (isFull()) return draw()
  const house = houseItself(),
    made: Variant = { id: newId(), set: {} }
  put(house, house, made.id, [...variantsNow(), made])
}
/** Two variants in one, as another variant. */
export function joinVariants(a: Variant, b: Variant) {
  keepVariant()
  const house = houseItself(),
    { why, ...both } = together(house, a, b)
  if (why || isFull()) return draw()
  const made: Variant = {
    id: newId(),
    ...(a.given && b.given ? { given: `${a.given} + ${b.given}`.slice(0, 60) } : {}),
    ...differenceOf(house.inputs, both.inputs)
  }
  put(both, house, made.id, [...variantsNow(), made])
}
/** Said in the corner with the way back, for what cannot be undone by another click. */
function tell(words: string, act: () => void) {
  const before = asItStands()
  act()
  state.told = { what: 'varied', house: before, words }
  draw()
}
export function removeVariant(id: number, words: string) {
  tell(words, () => {
    const rest = variantsNow().filter(item => item.id !== id)
    if (id === state.variant) put(houseItself(), undefined, undefined, rest)
    else state.variants = rest
  })
}
export function nameVariant(id: number, given: string) {
  const name = given.trim().slice(0, 60) || undefined
  state.variants = variantsNow().map(item => (item.id === id ? { ...item, given: name } : item))
  draw()
}
/**
 * The house becomes as this variant, or as it is on screen. The other variants stay what they are: the same house with
 * something else about it, so they have this change as well from now on.
 */
export function makeItTheHouse(words: string, id = state.variant) {
  tell(words, () => {
    keepTrial()
    const variants = variantsNow(),
      chosen = variants.find(item => item.id === id),
      next = !chosen || id === state.variant ? state : fitted(houseItself(), chosen)
    put(
      next,
      undefined,
      undefined,
      variants.filter(item => item !== chosen)
    )
  })
}
/** The example stays the example: with its changes it becomes a house of the visitor, and takes the other variants along. */
export function makeItMine(id = state.variant) {
  keepTrial()
  const variants = variantsNow(),
    chosen = variants.find(item => item.id === id),
    { inputs, files } = !chosen || id === state.variant ? state : fitted(houseItself(), chosen),
    rest = variants.filter(item => item !== chosen)
  adopt({
    origin: 'described',
    name: '',
    content: 'described',
    inputs: asOwn(inputs),
    files,
    ...(rest.length ? { variants: rest } : {})
  })
}
/** The house on screen is the example, which nobody can change for good. */
export const isOfExample = () => isExample(houseItself().inputs)
