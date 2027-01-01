// What can be done with the variants of the house on screen: look at one, start another, put two together, or make one of
// them the house. A variant begins by itself with the first change, see `attempt` in store.ts.
import { asOwn, isExample } from './example-house.ts'
import { adopt } from './house-list.ts'
import { canVary, draw, dropEmpty, finish, go, goOn, keepTrial, ownYear, state, stop } from './store.ts'
import { changesBetween } from './changes.ts'
import type { Change } from './changes.ts'
import { refusal } from './equipment.ts'
import { isDescribed } from './house-kind.ts'
import { decide, decisions } from './own.ts'
import type { Decision } from './own.ts'
import { differenceOf, fitted, isChanged, itself, mostVariants, newId, settled, together } from './variants.ts'
import { recall } from './worker.ts'
import type { Base, Inputs, Variant } from './types.ts'

export { canVary }
/** The variants as they are now, the one on screen included. */
export const variantsNow = (): readonly Variant[] => settled(state).variants ?? []
/** The house itself, whatever is on screen of it. */
export const houseItself = () => itself({ ...state, run: ownYear() })
export const variantHere = () => variantsNow().find(({ id }) => id === (state.broken ?? state.variant))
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
    broken: undefined,
    away: undefined,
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
/** What is left behind: a change is part of its variant, and a variant that changes nothing is none. */
function leave() {
  keepTrial()
  dropEmpty()
}
/** Looks at a variant, or at the house itself without a number. */
export function showVariant(id?: number) {
  if (id === state.variant && state.broken === undefined) return draw()
  leave()
  const house = houseItself(),
    variants = variantsNow(),
    next = variants.find(item => item.id === id)
  if (!next) return put(house, undefined, undefined, variants)
  const made = fitted(house, next)
  if (!made.why) return put(made, house, id, variants)
  // It has no picture and no figures. What is said of it stands in their place, over the house itself.
  put(house, undefined, undefined, variants)
  state.broken = id
}
/** A variant that changes nothing yet: whatever is changed next is part of it. */
export function newVariant() {
  leave()
  if (isFull()) {
    state.told = { what: 'full' }
    return draw()
  }
  const house = houseItself(),
    made: Variant = { id: newId(), set: {} }
  put(house, house, made.id, [...variantsNow(), made])
}
/** The house on screen with several changes at once, as another variant. False when there are as many as there can be. */
export function varyTo(inputs: Inputs) {
  const { files } = state
  leave()
  if (isFull()) {
    state.told = { what: 'full' }
    draw()
    return false
  }
  const house = houseItself(),
    made: Variant = {
      id: newId(),
      ...differenceOf(house.inputs, inputs),
      ...(files === house.files ? {} : { files })
    }
  put({ inputs, files }, house, made.id, [...variantsNow(), made])
  return true
}
/** The change with this key, made to a house that has it not. */
function withChange(from: Inputs, change: Change): Inputs {
  const { key, back } = change,
    inputs = { ...from, ...back }
  return isDescribed(from) && isDescribed(inputs) && key !== 'own' && decisions.includes(key as Decision)
    ? { ...inputs, own: decide(from.own, key as Decision) }
    : inputs
}
/** What one change of a variant is by itself: the house with it, and the variant without it. */
function parted(key: Change['key'], variant: Base): { alone: Inputs; rest: Inputs } | undefined {
  const house = houseItself(),
    there = changesBetween(house.inputs, variant.inputs).find(item => item.key === key),
    // Seen from the variant, the way back to the house's value is the change itself.
    here = changesBetween(variant.inputs, house.inputs).find(item => item.key === key)
  if (!there || !here) return
  const { trial } = state,
    rest = trial?.setting === key ? trial.from : { ...variant.inputs, ...there.back }
  return { alone: withChange(house.inputs, here), rest }
}
/** Whether a change can be calculated without the others of its variant. */
export function canStandAlone(key: Change['key']) {
  if (isFull()) return false
  const parts = parted(key, state)
  return Boolean(parts && !refusal(parts.alone) && !refusal(parts.rest))
}
/** One change gets a variant of its own, and leaves the one on screen. */
export function setApart(key: Change['key']) {
  const parts = parted(key, state)
  if (!parts || isFull()) return
  const house = houseItself(),
    { files } = state,
    made: Variant = { id: newId(), ...differenceOf(house.inputs, parts.alone) },
    list = variantsNow().map(item =>
      item.id === state.variant
        ? { id: item.id, given: item.given, files: item.files, ...differenceOf(house.inputs, parts.rest) }
        : item
    )
  keepTrial()
  put({ inputs: parts.alone, files: house.files === files ? files : house.files }, house, made.id, [...list, made])
}
/** The visitor's house has this already: the change is a correction, and every variant has it from now on. */
export function correct(key: Change['key'], words: string) {
  const parts = parted(key, state)
  if (!parts) return
  tell(words, () => {
    const { inputs, files, variant } = state,
      list = variantsNow(),
      house = { ...houseItself(), inputs: parts.alone, run: undefined }
    keepTrial()
    if (!isChanged(house, { inputs, files }) && !list.find(({ id }) => id === variant)?.given)
      return put(
        house,
        undefined,
        undefined,
        list.filter(({ id }) => id !== variant)
      )
    put(
      { inputs, files },
      house,
      variant,
      list.map(item => (item.id === variant ? { ...item, ...differenceOf(house.inputs, inputs) } : item))
    )
  })
}
/** The same variant once more, to go on from it. */
export function duplicate(id: number, given: string) {
  leave()
  const house = houseItself(),
    list = variantsNow(),
    from = list.find(item => item.id === id)
  if (!from || isFull()) return
  const made: Variant = { ...from, id: newId(), given: given.slice(0, 60) },
    fit = fitted(house, made)
  if (!fit.why) put(fit, house, made.id, [...list, made])
}

// ---- The description: of the house itself, whatever was on screen, or of the plan of one variant
/** Corrects the house. The variant that was on screen comes back afterwards. */
export function correctHouse() {
  const away = state.broken ?? state.variant
  if (away !== undefined) showVariant()
  state.away = away
  go({ describing: true, drawing: false, panel: '', sheet: '' })
}
/** Another plan or other windows, as a variant. */
export function varyPlan() {
  goOn()
  if (state.variant === undefined) newVariant()
  if (state.variant !== undefined) go({ describing: true, drawing: false, panel: '', sheet: '' })
}
/** After the description: back to what was on screen before it. */
export function described() {
  const { away } = state
  if (away !== undefined && variantsNow().some(({ id }) => id === away)) showVariant(away)
  else leave()
  state.away = undefined
}

/** Two variants in one, as another variant. */
export function joinVariants(a: Variant, b: Variant) {
  leave()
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
  act()
  state.told = { what: 'varied', words }
  draw()
}
export function removeVariant(id: number, words: string) {
  tell(words, () => {
    const rest = variantsNow().filter(item => item.id !== id)
    if (id === state.variant || id === state.broken) put(houseItself(), undefined, undefined, rest)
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
