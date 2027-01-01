// The variants of a house: the same house with some settings of its own. A variant keeps only what it changes, so that a
// correction to the house reaches every one of them. Nothing here knows the page: the acts are in variant-acts.ts.
import { changesBetween, inWords } from './changes.ts'
import { refusal } from './equipment.ts'
import { L } from './i18n.ts'
import { planDifference, planWith } from './panes.ts'
import { read, write } from './own.ts'
import type { Own } from './own.ts'
import type { Change } from './changes.ts'
import type { Base, House, Inputs, Patch, Setting, Variant, Version } from './types.ts'

/** A file holds no more, and nobody will look at as many. */
export const mostVariants = 30
/** Numbers follow the time, so that two tabs give no two houses or variants the same one. */
let last = 0
export const newId = () => (last = Math.max(Date.now(), last + 1))
/** The house that every change is counted from, also while the picture compares with the house just before the last one. */
export const firstOf = ({ start, trial }: Pick<House, 'start' | 'trial'>) => trial?.earlier ?? start

const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
/** What two descriptions say differently, answer by answer. Without an answer it is null: it is assumed again. */
function answersOf(before: string, after: string): Variant['own'] {
  const [a, b] = [before, after].map(text => read(text)) as [Own, Own],
    { decided: known = [], ...rest } = b,
    keys = (Object.keys({ ...a, ...rest }) as (keyof Own)[]).filter(
      key => key !== 'decided' && key !== 'plan' && !equal(a[key], b[key])
    ),
    drawn = planDifference(a.plan, b.plan),
    // What the variant decides is added to what the house has decided by then.
    decided = known.filter(key => !a.decided?.includes(key))
  if (!keys.length && !decided.length && !Object.keys(drawn).length) return undefined
  return {
    ...Object.fromEntries(keys.map(key => [key, b[key] ?? null])),
    ...drawn,
    ...(decided.length ? { decided } : {})
  }
}
/** What has to be kept of a variant to find it again from its house. */
export function differenceOf(house: Inputs, variant: Inputs): Pick<Variant, 'set' | 'own'> {
  const both = Boolean(house.own && variant.own),
    keys = (Object.keys(variant) as Setting[]).filter(key => variant[key] !== house[key] && !(both && key === 'own')),
    own = both && house.own !== variant.own ? answersOf(house.own, variant.own) : undefined
  return { set: Object.fromEntries(keys.map(key => [key, variant[key]])) as Patch, ...(own ? { own } : {}) }
}
/** The house with what a variant changes. Throws when the two descriptions do not go together any more. */
export function applied(house: Inputs, { set, own }: Pick<Variant, 'set' | 'own'>): Inputs {
  const inputs = { ...house, ...set }
  if (!own) return inputs
  const { decided = [], plan, panes, ...answers } = own,
    now = read(inputs.own),
    drawn = planWith(now.plan, { plan, panes }),
    merged = {
      ...now,
      ...answers,
      plan: drawn ?? null,
      decided: [...new Set([...(now.decided ?? []), ...(decided ?? [])])]
    },
    text = write(Object.fromEntries(Object.entries(merged).filter(([, value]) => value !== null)) as Own)
  read(text)
  return { ...inputs, own: text }
}
/** A variant as a house of its own, or why it cannot be one since the house was changed. */
export function fitted(house: Base, variant: Variant): Base & { why?: string | undefined } {
  try {
    const inputs = applied(house.inputs, variant)
    return { inputs, files: variant.files ?? house.files, why: refusal(inputs) }
  } catch (error) {
    return { ...house, why: (error as Error).message }
  }
}
/** The house with the one on screen written back into its variant: only the screen has what was changed last. */
export function settled<Kept extends Pick<House, 'inputs' | 'files' | 'start' | 'trial' | 'variants' | 'variant'>>(
  house: Kept
): Kept {
  const { inputs, files, variants, variant } = house,
    first = itself(house)
  if (variant === undefined) return house
  return {
    ...house,
    variants: variants?.map(item =>
      item.id === variant
        ? {
            id: item.id,
            given: item.given,
            ...differenceOf(first.inputs, inputs),
            ...(files === first.files ? {} : { files })
          }
        : item
    )
  }
}
/** The house itself, whatever is on screen of it. */
export const itself = (house: Pick<House, 'inputs' | 'files' | 'run' | 'start' | 'trial'>): Version =>
  firstOf(house) ?? { inputs: house.inputs, files: house.files, run: house.run }

/** Whether a house as it is on screen says something else than the house itself. What was only decided moves nothing. */
export const isChanged = (house: Base, now: Base) =>
  changesBetween(house.inputs, now.inputs).length > 0 ||
  (house.files !== now.files && (house.inputs.climate === 'csv' || now.inputs.climate === 'csv'))
/**
 * Changes that are in no variant become one. An earlier version of the page asked whether to keep them, and a file or a
 * link can still hold them: nothing that it shows moves by this. A study has no variants.
 */
export function gathered<Kept extends Omit<House, 'id' | 'name' | 'origin' | 'content'> & { id?: number }>(
  house: Kept
): Kept {
  const first = firstOf(house)
  if (house.study || house.variant !== undefined || !first || !isChanged(first, house)) return house
  const variants = house.variants ?? [],
    same = variants.find(item => !isChanged(fitted(first, item), house))
  // A tab with an earlier version of the page writes them again beside the variant that they became.
  if (same) return { ...house, variant: same.id }
  // The number follows from that of the house: another tab reads the same one. A variant that has it stays as it is.
  let id = house.id ? house.id + 0.5 : newId()
  while (variants.some(item => item.id === id)) id += 1 / 256
  return settled({ ...house, variants: [...variants, { id, set: {} }], variant: id })
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
/** These say what they are by themselves: a stove needs no "heating" before it. */
const plainly: Setting[] = ['heat', 'example']
/** In French these grades are those of an insulation, and agree with it. */
const insulations: Setting[] = ['wall', 'roof', 'slab']
function titled({ key, label, text }: Change, inputs: Inputs) {
  if (key === 'own')
    return text === L('fenêtres', 'windows') ? L('Autres fenêtres', 'Other windows') : L('Autre plan', 'Another plan')
  const said = inWords(key, inputs)
  if ((plainly as Change['key'][]).includes(key)) return said
  return (
    label +
    L(' : ', ': ') +
    ((insulations as Change['key'][]).includes(key) && !/\d/.test(said) ? L('isolation ', '') : '') +
    said
  )
}
/** The name that a variant has until somebody gives it another: what it changes. */
export function titleOf(house: Inputs, inputs: Inputs) {
  const changes = changesBetween(house, inputs)
  if (!changes.length) return L('Nouvelle variante', 'New variant')
  if (changes.length < 2) return capital(titled(changes[0], inputs))
  // Several are named in a word each: all of them count, and the last one is what was just added.
  const names = changes.map(item => (item.key === 'own' ? titled(item, inputs) : item.label)),
    shown = names.length > 3 ? names.slice(0, 2) : names,
    rest = names.length - shown.length
  return shown.join(' + ') + (rest ? ` + ${rest}` : '')
}

/** What several variants change alike: put together, only one of them can have it. */
export const clash = (house: Inputs, a: Inputs, b: Inputs) =>
  changesBetween(house, a).filter(
    ({ key }) =>
      changesBetween(house, b).some(item => alike(item.key, key)) &&
      changesBetween(a, b).some(item => alike(item.key, key))
  )
/** The walls and the glazing of each window are in one plan, and only one of two can count. */
const alike = (a: Change['key'], b: Change['key']) => a === b || [a, b].every(key => key === 'own' || key === 'panes')
/** Two variants in one, or why that house cannot be calculated. */
export function together(house: Base, a: Variant, b: Variant): Base & { why?: string | undefined } {
  const first = fitted(house, a)
  return first.why ? first : fitted(first, b)
}
