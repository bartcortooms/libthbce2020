// The houses of the page: the example with its changes (0), and those of the visitor, as many as they open. One of them is on
// screen: what is there is newer than its place on the list, which `openHouses` puts right.
import { backToYear, differs, draw, finish, firstHouse, ownYear, state, stop } from './store.ts'
import { recall } from './worker.ts'
import { firstOf, itself, settled } from './variants.ts'
import type { Study } from './studies.ts'
import type { House } from './types.ts'

export const onScreen = () => state.houses.find(house => house.id === state.house)!
/** The houses as they stand now. A trial whose year is not there yet leaves no trace. */
export function openHouses(): House[] {
  const { trial, start } = state,
    now = parked(),
    kept: House =
      trial?.stage === 'run'
        ? { ...now, ...start, start: trial.earlier, trial: undefined }
        : { ...now, start: firstOf(state), trial: undefined }
  return state.houses.map(house => (house.id === state.house ? settled(kept) : house))
}
/** The house on screen as it leaves it, with its trial: it comes back with the same question open. */
function parked(): House {
  const { inputs, files, start, trial, variants, variant } = state
  return settled({ ...onScreen(), inputs, files, run: ownYear(), start, trial, variants, variant })
}
const park = () => state.houses.map(house => (house.id === state.house ? parked() : house))
/** Nothing was answered yet about a new house, and it has no name: there is nothing of the visitor in it. */
export const isBlank = (house: House) =>
  Boolean(house.blank) && !house.given && markOf(house.id === state.house ? parked() : house) === house.opened
/** Every house with the changes of this moment and without its years, for the way back. */
export const asTheyStand = (): House[] =>
  park().flatMap(house => {
    if (isBlank(house)) return []
    const start = firstOf(house)
    return [{ ...house, run: undefined, trial: undefined, start: start && { ...start, run: undefined } }]
  })
/** The house shown before this one, for when this one cannot be calculated. */
let earlier: number | undefined
export const houseBefore = () =>
  state.run || state.trial ? undefined : state.houses.find(house => house.id === earlier && house.id !== state.house)
/** After a failed change: back to what was calculated last, in this house or in the one before it. */
export function backToShown() {
  const house = houseBefore()
  if (house) show(house.id)
  else backToYear()
}
/** Puts another house on screen as it was left. */
export function show(id: number) {
  const house = state.houses.find(item => item.id === id)
  if (!house) return
  if (id === state.house) return draw()
  if (!houseBefore()) earlier = state.house
  state.houses = park()
  put(house)
}
function put(house: House) {
  const { id, inputs, files, run, start, trial, variants, variant } = house
  stop()
  state.houses = state.houses.flatMap(item =>
    item.id === id ? [{ ...item, used: Date.now() }] : isBlank(item) ? [] : [item]
  )
  Object.assign(state, {
    house: id,
    inputs,
    files,
    // Without its own year nothing is shown of this house: the one on screen is that of another.
    run,
    start,
    trial: trial && { ...trial, stage: run ? 'done' : 'run' },
    variants,
    variant,
    comparing: false,
    side: 'after',
    delta: false,
    panel: trial?.setting ?? '',
    describing: false,
    drawing: false,
    busy: false,
    error: '',
    notice: '',
    told: undefined
  })
  finish()
}
/** A short mark of a house and what it is compared with, whatever the order of its settings. */
export function markOf(house: Pick<House, 'inputs' | 'files' | 'start' | 'trial' | 'variants' | 'variant'>) {
  const { variants, variant } = settled(house),
    // Another variant on screen is no other work.
    inputs = variant === undefined ? house.inputs : itself(house).inputs,
    start = firstOf(house)?.inputs,
    kept = variants?.length ? [variants.map(({ given, set, own }) => [given, set, own])] : [],
    text = JSON.stringify([inputs, start && differs(start, inputs) ? start : null, ...kept], (_, value) =>
      value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
        : value
    )
  let a = 5381,
    b = 52711
  for (let i = 0; i < text.length; i++) {
    a = (a * 33) ^ text.charCodeAt(i)
    b = (b * 31) ^ text.charCodeAt(i)
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36)
}
/** Something would be lost with this house: work that is in no file. */
export const holdsWork = (house: House) => {
  const now = markOf(house)
  return now !== house.opened && now !== house.saved
}
export const firstMark = markOf(state.houses[0])
state.houses[0].opened = firstMark
/** The house on screen was written to a file. */
export function markSaved() {
  const now = openHouses().find(({ id }) => id === state.house)!
  state.houses = state.houses.map(house => (house.id === state.house ? { ...house, saved: markOf(now) } : house))
}
/** Whether these are the example as it opens: it has its place already. */
const isFirst = (house: House) => markOf(house) === firstMark
/** Numbers follow the time, so that two tabs give no two houses the same one. */
let last = 0
export const newId = () => (last = Math.max(Date.now(), last + 1))
/** The variants of a file, with the numbers that tell them apart here. */
export function variantsOf({
  variants,
  variant
}: Pick<Study, 'variants' | 'variant'>): Pick<House, 'variants' | 'variant'> {
  if (!variants) return {}
  const list = variants.map(item => ({ ...item, id: newId() }))
  return { variants: list, variant: variant === undefined ? undefined : list[variant].id }
}
/** The least number that no described house without a name has. */
function nextNth(houses: readonly House[]) {
  const taken = houses.filter(({ origin }) => origin === 'described').map(({ nth }) => nth ?? 1)
  let nth = 1
  while (taken.includes(nth)) nth++
  return nth
}
/** Opens a house beside the others. The same one, left as it was, is not opened again. */
export function adopt(made: Omit<House, 'id'>) {
  const all = openHouses(),
    house: House = { ...made, id: newId() },
    mark = markOf(house)
  house.opened = mark
  // On a first visit nothing is calculated yet: a link to the example as it is starts its year like any other house.
  // A change whose year is not there yet is in no mark, so with one on screen the house is another one.
  const settled = (state.run || state.busy || state.error || state.notice) && state.trial?.stage !== 'run',
    known = isFirst(house)
      ? all.find(item => !item.id && isFirst(item))
      : all.find(item => item.id && markOf(item) === mark && item.content === house.content)
  if (known && (settled || known.id !== state.house)) return show(known.id)
  // The example of a link takes its place when nobody changed the one that is there.
  if (isFirst(house) && known) return begun(known)
  if (house.origin === 'described') house.nth = nextNth(all)
  begun(house)
}
/** Puts a house that is new here on screen. */
function begun(house: House) {
  const others = park().filter(({ id }) => id !== house.id)
  if (house.id !== state.house) earlier = state.house
  state.houses = [...others, { ...house, used: Date.now() }]
  put(house)
}
/** The example as it opens. What was changed in it can be taken back while the note stands. */
export function freshExample() {
  const was = park().find(({ id }) => !id)
  begun({ ...firstHouse(), opened: firstMark })
  if (was && holdsWork(was)) state.told = { what: 'removed', house: was }
  draw()
}
/** Takes a house off the list. It can be put back at once, and for some weeks from the end of the list. */
export function removeHouse(id: number) {
  const house = park().find(item => item.id === id)
  if (!house || !id) return
  if (isBlank(house)) return abandon()
  leaveOut(house)
  state.told = { what: 'removed', house }
  draw()
}
function leaveOut(house: House) {
  state.houses = park().filter(({ id }) => id !== house.id)
  state.removed = [{ house: { ...house, run: undefined }, when: Date.now() }, ...state.removed]
  if (house.id === state.house) put(state.houses.find(({ id }) => !id)!)
}
/** Puts a house back that was removed some time ago, and shows it. */
export function putBack(id: number) {
  const found = state.removed.find(({ house }) => house.id === id)
  if (!found) return
  state.removed = state.removed.filter(item => item !== found)
  begun(found.house)
}
/** For somebody who does not want them to stay on this device. */
export function forgetRemoved() {
  state.removed = []
  draw()
}
/** Leaves the form of a new house in which nothing was answered: to the house that was on screen before it. */
export function abandon() {
  const back = state.houses.find(({ id }) => id === earlier) ?? state.houses.find(({ id }) => !id)!
  if (isBlank(onScreen())) put(back)
}
/** The visitor takes a new house with all that is assumed of it. */
export function accept() {
  state.houses = state.houses.map(house => (house.id === state.house ? { ...house, blank: undefined } : house))
}
/** Houses as they were before a step, or after it, with the one that was on screen then. */
export function restore(turned: readonly { id: number; house: House | undefined }[], screen: number) {
  const { house: was, run, describing, comparing, view, panel } = state,
    back = new Map(turned.map(({ id, house }) => [id, house])),
    kept = park().flatMap(house => (back.has(house.id) ? (back.get(house.id) ?? []) : house)),
    come = turned.flatMap(({ id, house }) => (house && !kept.some(item => item.id === id) ? [house] : [])),
    houses = [...kept, ...come],
    gone = park().filter(({ id }) => back.has(id) && !back.get(id)),
    next = houses.find(({ id }) => id === screen) ?? houses.find(({ id }) => !id)!
  state.houses = houses
  state.removed = [
    ...gone.map(house => ({ house: { ...house, run: undefined }, when: Date.now() })),
    ...state.removed.filter(({ house }) => !houses.some(({ id }) => id === house.id))
  ]
  // The picture that is there stays until the year of the same house is known again.
  const there = next.id === was
  put({ ...next, run: recall(next.inputs) || (there ? run : undefined) })
  if (there) Object.assign(state, { describing, comparing, view, panel })
}
/** The visitor names a house. Without a name it has the one it came with. */
export function rename(id: number, given: string) {
  const name = given.trim().slice(0, 60) || undefined
  state.houses = state.houses.map(house => (house.id === id ? { ...house, given: name } : house))
  draw()
}
/** The house on screen as another tab has it now. */
export function follow(house: House) {
  restore([{ id: house.id, house }], house.id)
}
/** Houses that another tab changed, or an earlier visit left. The one on screen stays as it is here. */
export function takeIn(houses: readonly House[], gone: readonly number[] = []) {
  const theirs = houses.filter(({ id }) => id && id !== state.house),
    ids = new Set([...theirs.map(({ id }) => id), ...gone.filter(id => id && id !== state.house)])
  state.houses = [...state.houses.filter(({ id }) => !ids.has(id)), ...theirs]
}
/** The houses of an earlier visit to this tab, with the one that was on screen. */
export function reopen(houses: House[], id: number) {
  state.houses = houses
  put(houses.find(house => house.id === id) ?? houses[0])
}
