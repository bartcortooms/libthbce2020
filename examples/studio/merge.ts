// One house changed in two tabs. What only one of them changed is taken from that one, variant by variant. What both
// changed stays as it is in the tab that is looked at.
//
// The house itself and its variants belong to both tabs. What a tab has on screen is its own: which variant that is, and
// the changes of a study, which are in no variant. Another tab does not know of them, so what it writes says nothing about them.
import { changesBetween } from './changes.ts'
import { differenceOf, fitted, itself, newId } from './variants.ts'
import type { Study } from './studies.ts'
import type { Base, House, Variant } from './types.ts'

/** One text for one content: what comes from the list has its settings in another order, and leaves out the empty ones. */
const text = (value: unknown) =>
  JSON.stringify(value, (_, item: unknown) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(
          Object.entries(item)
            .filter(([, inner]) => inner !== undefined && inner !== '')
            .toSorted(([a], [b]) => (a < b ? -1 : 1))
        )
      : item
  )
type Item = {
  saved: Pick<Study, 'current' | 'reference' | 'variants' | 'variant'> & { language?: unknown }
  ids?: number[] | undefined
  trial?: { setting: string } | undefined
}
/** The changes on screen that are in no variant. */
const looseOf = ({ saved: { current, reference, variant } }: Item) =>
  variant === undefined && reference && text(current) !== text(reference) ? text(current) : ''
/** What a tab has on screen of a house, as it was written. */
export const viewOf = (item: Item) =>
  [looseOf(item) || item.ids?.[item.saved.variant ?? -1], item.trial?.setting].filter(Boolean).join()
/** What both tabs share of it: the house itself with its variants and its names. */
const sharedOf = (item: Item) =>
  text({
    ...item,
    used: undefined,
    trial: undefined,
    saved: {
      ...item.saved,
      current: item.saved.reference ?? item.saved.current,
      reference: undefined,
      variant: undefined,
      language: undefined
    }
  })
export const sharesAll = (a: Item, b: Item) => sharedOf(a) === sharedOf(b)
/**
 * Whether the list lacks something of this tab. `view` is what this tab had on screen when it wrote last. That another tab
 * looks at something else is no reason to write: the two would write over each other without end.
 */
export const isUnwritten = (mine: Item, list: Item | undefined, view: string | undefined) =>
  !list || !sharesAll(mine, list) || viewOf(mine) !== view || Boolean(looseOf(mine) && !looseOf(list))

const contentOf = ({ given, set, own }: Variant) => text([given, set, own])

/** What the visitor chose about a study, without the file itself: a list never has that. */
const chosenOf = ({ study }: House) =>
  study &&
  text([
    study.buildings,
    study.position,
    study.settings,
    study.permit,
    study.last,
    study.equipment,
    study.parts,
    study.example
  ])
const orderOf = (house: House | undefined) => (house?.variants ?? []).map(({ id }) => id)

/**
 * `base` is what both tabs had last. Where nothing was changed here, all is as in the other tab, the order as well: so
 * two tabs come to the same house, and stop writing.
 */
export function merged(base: House | undefined, mine: House, theirs: House): House {
  const takesTheirs = (of: (house: House) => string) =>
      base !== undefined && of(mine) === of(base) && of(theirs) !== of(base),
    find = (house: House | undefined, id: number) => house?.variants?.find(item => item.id === id),
    orders = takesTheirs(house => text(orderOf(house))) ? [theirs, mine] : [mine, theirs],
    ids = [...new Set(orders.flatMap(orderOf))],
    variants = ids.flatMap(id => {
      const [was, here, there] = [base, mine, theirs].map(house => find(house, id)),
        kept = (item: Variant | undefined) => item && (!was || contentOf(item) !== contentOf(was))
      if (here && there) return [kept(here) || !kept(there) ? here : { ...there, files: here.files }]
      // One tab has it and the other does not: it is new there, or it was removed here.
      if (here) return !was || kept(here) ? [here] : []
      return there && (!was || kept(there)) ? [there] : []
    }),
    first: Base = itself(takesTheirs(house => text(itself(house).inputs)) ? theirs : mine),
    here = itself(mine),
    studied = takesTheirs(house => chosenOf(house) ?? ''),
    house: House = {
      ...mine,
      ...(studied && theirs.study
        ? { study: { ...theirs.study, text: mine.study?.text }, content: theirs.content, run: undefined }
        : {}),
      brief: takesTheirs(({ brief }) => text([brief])) ? theirs.brief : mine.brief,
      given: takesTheirs(({ given }) => text(given)) ? theirs.given : mine.given,
      opened: theirs.opened ?? mine.opened,
      saved: takesTheirs(({ saved }) => text(saved)) ? theirs.saved : mine.saved,
      variants: variants.length || mine.variants || theirs.variants ? variants : undefined
    },
    shown = variants.find(({ id }) => id === mine.variant)
  if (shown) {
    const { inputs, files, why } = fitted(first, shown)
    // Without a year of its own it cannot stay on screen.
    if (!why) return { ...house, inputs, files, start: first, trial: undefined, run: undefined }
  }
  if (mine.variant === undefined) {
    if (text(first.inputs) === text(here.inputs)) return house
    if (changesBetween(here.inputs, mine.inputs).length) {
      const loose: Variant = {
          id: newId(),
          ...differenceOf(here.inputs, mine.inputs),
          ...(mine.files === here.files ? {} : { files: mine.files })
        },
        { inputs, files, why } = fitted(first, loose)
      if (!why) return { ...house, inputs, files, start: first, trial: undefined, run: undefined }
      // They do not go with the house as it is now. As a variant they are not lost.
      house.variants = [...variants, loose]
    }
  }
  return {
    ...house,
    variant: undefined,
    inputs: first.inputs,
    files: here.files,
    start: undefined,
    trial: undefined,
    run: undefined
  }
}
