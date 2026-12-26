// One house changed in two tabs. What only one of them changed is taken from that one, variant by variant. What both
// changed stays as it is in the tab that is looked at.
import { fitted, itself } from './variants.ts'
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
/** The house itself, and the changes on screen that are in no variant. */
const heartOf = (house: House) => {
  const { inputs } = itself(house)
  return text([inputs, house.variant === undefined && house.start ? house.inputs : null])
}
const contentOf = ({ given, set, own }: Variant) => text([given, set, own])

/** `base` is what both tabs had last. */
export function merged(base: House | undefined, mine: House, theirs: House): House {
  const takesTheirs = (of: (house: House) => string) =>
      base !== undefined && of(mine) === of(base) && of(theirs) !== of(base),
    find = (house: House | undefined, id: number) => house?.variants?.find(item => item.id === id),
    ids = [...new Set([...(mine.variants ?? []), ...(theirs.variants ?? [])].map(({ id }) => id))],
    variants = ids.flatMap(id => {
      const [was, here, there] = [base, mine, theirs].map(house => find(house, id)),
        kept = (item: Variant | undefined) => item && (!was || contentOf(item) !== contentOf(was))
      if (here && there) return [kept(here) || !kept(there) ? here : { ...there, files: here.files }]
      // One tab has it and the other does not: it is new there, or it was removed here.
      if (here) return !was || kept(here) ? [here] : []
      return there && (!was || kept(there)) ? [there] : []
    }),
    heart = takesTheirs(heartOf) ? theirs : mine,
    first: Base = itself(heart),
    house: House = {
      ...mine,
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
  if (heart === mine && mine.variant === undefined) return house
  // The changes on screen that are in no variant are those of the tab that the house comes from.
  const loose = heart.variant === undefined ? heart : { ...first, start: undefined }
  return {
    ...house,
    variant: undefined,
    inputs: loose.inputs,
    files: mine.files,
    start: loose.start,
    trial: undefined,
    run: undefined
  }
}
