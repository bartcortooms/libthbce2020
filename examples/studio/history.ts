// One way back for everything that is done to the houses: a setting, an answer, a variant, a name, or a house that was taken
// off the list. Nobody tells this file what they do. Before each drawing it sees what became different and keeps the houses
// as they were. What is only looked at is no step: another house, figure or moment, or a file that is opened.
import { isOffices } from './house-kind.ts'
import { changesBetween } from './changes.ts'
import type { Change } from './changes.ts'
import { L } from './i18n.ts'
import { accept, asTheyStand, isBlank, onScreen, restore } from './house-list.ts'
import { draw, state } from './store.ts'
import { itself, titleOf } from './variants.ts'
import type { Base, House, Step, Turned, Variant } from './types.ts'

/** Enough for an afternoon. A step holds no year. */
const most = 200
/** What follows this soon on the same thing is one gesture: a slider, or a wall that is pulled. */
const gesture = 800
let past: Step[] = [],
  next: Step[] = [],
  base: House[] | undefined,
  here = 0

const sameBase = (a: Base, b: Base) =>
  (a.inputs === b.inputs || !changesBetween(a.inputs, b.inputs).length) &&
  (a.files === b.files || (a.inputs.climate !== 'csv' && b.inputs.climate !== 'csv')) &&
  a.inputs.own === b.inputs.own
const textOf = ({ given, set, own }: Variant) => JSON.stringify([given, set, own])
/** A variant that was only begun, without a change or a name, is none yet: it goes when something else is looked at. */
const begun = (list: readonly Variant[] = []) =>
  list.filter(({ given, set, own, files }) => given || own || files || Object.keys(set).length)
const sameVariants = (a: readonly Variant[], b: readonly Variant[]) =>
  a.length === b.length &&
  a.every((item, i) => item.id === b[i].id && item.files === b[i].files && textOf(item) === textOf(b[i]))
/** The changes on screen of a house that shows no variant. */
const loose = ({ variant, inputs, files }: House, first: Base): Base =>
  variant === undefined ? { inputs, files } : first
/** Whether two moments of a house say the same of it. Which of its variants is looked at is no difference. */
function same(a: House, b: House) {
  if (a === b) return true
  // Another building of the same file is looked at, like another house.
  if (a.study && b.study && a.inputs.json !== b.inputs.json) return true
  const [first, second] = [itself(a), itself(b)]
  return (
    a.given === b.given &&
    sameBase(first, second) &&
    sameBase(loose(a, first), loose(b, second)) &&
    sameVariants(begun(a.variants), begun(b.variants))
  )
}
/** A house that was opened is no work of the visitor. One that they described, or copied, is. */
const isMade = ({ origin }: House) => origin === 'described'

/** Sees what became different since the last drawing. */
export function record() {
  const now = asTheyStand(),
    was = base ?? now,
    from = here,
    ids = new Set([...was, ...now].map(({ id }) => id)),
    houses = [...ids].flatMap((id): Turned[] => {
      const before = was.find(house => house.id === id),
        after = now.find(house => house.id === id)
      return (before && after ? same(before, after) : !before && !isMade(after!)) ? [] : [{ id, before, after }]
    })
  base = now
  here = state.house
  // Once something was answered the house stays, also when that is taken back.
  if (onScreen().blank && !isBlank(onScreen())) accept()
  if (!houses.length) return
  const step: Step = { houses, from, to: here, at: Date.now() },
    last = past.at(-1)
  next = []
  // The note in the corner is about the step before this one, unless this is its first drawing.
  const fresh = state.told && !state.told.step
  state.told = fresh ? { ...state.told!, step } : undefined
  if (last && !fresh && isOneGesture(last, step)) {
    last.houses[0].after = houses[0].after
    last.at = step.at
    return
  }
  past = [...past, step].slice(-most)
}
function isOneGesture(last: Step, step: Step) {
  const [a, b] = [last.houses[0], step.houses[0]]
  if (last.houses.length > 1 || step.houses.length > 1 || a.id !== b.id || step.at - last.at > gesture) return false
  return Boolean(a.before && a.after && b.before && b.after) && saidOf(a).join() === saidOf(b).join()
}
/** What another tab did to houses that are not on screen: there is no way back to before it from here. */
export function forget(ids: readonly number[]) {
  const without = (steps: Step[]) => steps.filter(({ houses }) => !houses.some(({ id }) => ids.includes(id)))
  past = without(past)
  next = without(next)
  const now = asTheyStand()
  base = base && [...base.filter(({ id }) => !ids.includes(id)), ...now.filter(({ id }) => ids.includes(id))]
}
/** For the tests: as if the page was just opened. */
export function begin() {
  past = []
  next = []
  base = undefined
  here = state.house
  record()
}

export const canUndo = () => past.length > 0
function turn(step: Step, side: 'before' | 'after') {
  const { houses, from, to } = step,
    screen = side === 'before' ? from : to
  // A house that was not on screen comes back to the list, and the page stays where it is.
  restore(
    houses.map(item => ({ id: item.id, house: item[side] })),
    houses.some(({ id }) => id === from || id === to) ? screen : state.house
  )
  base = asTheyStand()
  here = state.house
  state.told = { what: side === 'before' ? 'undone' : 'redone', step }
  draw()
}
export function undo() {
  record()
  const step = past.pop()
  if (!step) return
  next.push(step)
  turn(step, 'before')
}
export function redo() {
  record()
  const step = next.pop()
  if (!step) return
  past.push(step)
  turn(step, 'after')
}

// ---- A step in words
const small = (text: string) => (/^.[a-zà-ÿ’ ]/.test(text) ? text[0].toLowerCase() + text.slice(1) : text)
const labels = (list: readonly Change[]) =>
  list.length > 2 ? [L(`${list.length} réglages`, `${list.length} settings`)] : list.map(({ label }) => small(label))
/** The name of a variant in the house that it belongs to. */
function nameIn(house: House, variant: Variant) {
  if (variant.given) return variant.given
  const { inputs } = itself(house)
  return titleOf(inputs, { ...inputs, ...variant.set })
}
function ofVariants(before: House, after: House): string[] {
  const [a, b] = [begun(before.variants), begun(after.variants)],
    gone = a.filter(item => !b.some(({ id }) => id === item.id)),
    come = b.filter(item => !a.some(({ id }) => id === item.id))
  if (gone.length) return [L('retirer la variante « ', 'remove the variant “') + nameIn(before, gone[0]) + L(' »', '”')]
  if (come.length) {
    // The first change makes the variant: the change is what the visitor did.
    const { inputs } = itself(after),
      first = [undefined, come[0].id].includes(before.variant),
      list = first ? changesBetween(inputs, { ...inputs, ...come[0].set }) : []
    return list.length === 1 ? labels(list) : [L('une autre variante', 'another variant')]
  }
  return b.flatMap(item => {
    const was = a.find(({ id }) => id === item.id)!
    if (textOf(was) === textOf(item) && was.files === item.files) return []
    if (was.given !== item.given) return [L('le nom d’une variante', 'the name of a variant')]
    const [first, second] = [itself(before).inputs, itself(after).inputs],
      list = changesBetween({ ...first, ...was.set }, { ...second, ...item.set })
    return list.length ? labels(list) : [L('la description', 'the description')]
  })
}
/** What was done to one house, in the fewest words. */
function saidOf({ before, after }: Turned): string[] {
  if (!before)
    return [
      isOffices(itself(after!).inputs)
        ? L('de nouveaux bureaux', 'new offices')
        : L('une nouvelle maison', 'a new house')
    ]
  if (!after) return [L('retirer une maison de la liste', 'remove a house from the list')]
  if (before.given !== after.given) return [L('le nom de la maison', 'the name of the house')]
  const [first, second] = [itself(before), itself(after)],
    facts = changesBetween(first.inputs, second.inputs),
    [a, b] = [loose(before, first), loose(after, second)],
    tried = before.variant === undefined && after.variant === undefined ? changesBetween(a.inputs, b.inputs) : [],
    variants = ofVariants(before, after)
  if (facts.length && (variants.length || !tried.length))
    return [
      isOffices(second.inputs)
        ? L('mettre à jour les bureaux', 'update the offices')
        : L('mettre à jour la maison', 'update the house')
    ]
  if (tried.length) return labels(tried)
  if (variants.length) return variants
  if (a.files !== b.files || first.files !== second.files) return [L('la météo', 'the weather')]
  return [L('la description', 'the description')]
}
export const wordsOf = ({ houses }: Step) => houses.flatMap(saidOf).join(', ')
/** What the button takes back, for who points at it or listens. */
export const undoWords = () => {
  const step = past.at(-1)
  return step ? L('Annuler : ', 'Undo: ') + wordsOf(step) : L('Rien à annuler', 'Nothing to undo')
}

/** Ctrl+Z, and with the shift key once more. A field of text has its own, and so has the plan while it is drawn. */
export function bindUndo() {
  document.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z' || event.defaultPrevented) return
    const at = event.target as HTMLElement
    if (at.matches('textarea, input:not([type="range"], [type="radio"], [type="checkbox"])')) return
    if (state.drawing || document.querySelector('dialog[open]')) return
    event.preventDefault()
    ;(event.shiftKey ? redo : undo)()
  })
}
