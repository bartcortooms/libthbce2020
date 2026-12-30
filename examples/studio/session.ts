// The houses that the browser keeps. The list of the visitor's houses stays on this device, for every tab and the next visit.
// What is on screen, with the example, is kept for this tab alone. Weather files and the original XML of a study are never
// written. When the storage is full or refused the page works without it, and says what a reload would lose.
import { changesBetween } from './changes.ts'
import { isExample } from './example-house.ts'
import { firstMark, follow as show, holdsWork, isBlank, openHouses, reopen, takeIn, variantsOf } from './house-list.ts'
import { forget } from './history.ts'
import { isUnwritten, merged, sharesAll, viewOf } from './merge.ts'
import { isDeclaration, isDescribed } from './house-kind.ts'
import { dropYear, keepYear } from './kept-year.ts'
import { draw, firstHouse, opening, stale, state } from './store.ts'
import { firstOf, gathered, newId } from './variants.ts'
import { contentOf } from './rsee.ts'
import { jsonOf } from './study-read.ts'
import { untouched } from './houses.ts'
import { readStudy, snapshot } from './studies.ts'
import type { House, Inputs, OpenedStudy, Origin, Setting } from './types.ts'
import type { Study } from './studies.ts'

const key = 'atelier.session',
  /** The list of the visitor's houses. */
  shelf = 'atelier.houses',
  /** Those that were taken off it. */
  bin = 'atelier.removed',
  /** For this long. */
  days = 30,
  format = 1
/** A house as it is written: the format of a saved file, and what its study said. */
interface Written {
  id: number
  origin: Origin
  name: string
  content?: string
  saved: Study
  study?: Omit<OpenedStudy, 'text' | 'json'>
  brief?: House['brief']
  used?: number | undefined
  given?: string | undefined
  nth?: number | undefined
  start?: string | undefined
  mark?: string | undefined
  /** The numbers of its variants, in the order of the file: another tab knows them by these. */
  ids?: number[] | undefined
  /** When it was removed. */
  when?: number | undefined
  /** The change on trial, with the house it is tried on: it comes back as a question, not as a change that was kept. */
  trial?: { setting: Setting; on: Study } | undefined
}
interface Session {
  format: typeof format
  /** The address the page was opened with: a reload does not open its link again. */
  link: string
  house: number
  houses: Written[]
  /** What an earlier version of the page had replaced. */
  replaced?: Written[]
}
interface Shelf {
  format: typeof format
  houses: Written[]
}

type Look = Pick<typeof state, 'fig' | 'near' | 'hour' | 'period'>
export function write(house: House, { fig, near, hour, period }: Look, listed = false): Written {
  const {
      id,
      origin,
      name,
      used,
      given,
      nth,
      content,
      inputs,
      study,
      brief,
      trial,
      opened,
      saved: mark,
      variants,
      variant,
      part
    } = house,
    label = { id, origin, name, used, given, nth, ids: variants?.length ? variants.map(item => item.id) : undefined },
    written = (now: Inputs) => snapshot(false, { inputs: now, start: undefined, fig, near, hour, period }),
    saved = snapshot(false, {
      ...{ inputs, start: firstOf(house), fig, near, hour, period, variants, variant },
      // Which part is looked at is of a tab, like the rest of what is on screen.
      part: listed ? undefined : part
    }),
    tried = trial && { setting: trial.setting, on: written(trial.from) }
  if (!study) return { ...label, content, saved, start: opened, mark, trial: tried, brief }
  const { buildings, position, settings, permit, last, equipment, parts, together, zones, example } = study
  // The declaration is written once: the content is made from it again.
  return {
    ...label,
    saved,
    start: opened,
    mark,
    trial: tried,
    study: { buildings, position, settings, permit, last, equipment, parts, together, zones, example }
  }
}
/** The variants with the numbers that they had. Before they were written down, both tabs count them from the house. */
function numbered({ variants, variant }: Pick<House, 'variants' | 'variant'>, { id, ids }: Written) {
  if (!variants) return {}
  const list = variants.map((item, i) => ({ ...item, id: ids?.[i] ?? id + (i + 1) / 100 }))
  return {
    variants: list,
    variant: variant === undefined ? undefined : list[variants.findIndex(item => item.id === variant)].id
  }
}
/** A house as it is found again. Its years are to be calculated. */
export function read(written: Written): House {
  const { id, origin, name, used, given, nth, content = '', study, brief, start, mark, trial: tried } = written,
    found = readStudy(written.saved, false),
    { current, reference } = found,
    first = reference ? { inputs: reference, files: {} } : undefined,
    opened = study && { ...study, text: undefined, json: jsonOf(study) },
    house: House = {
      ...{ id, origin, name, used, given, nth },
      content: opened ? contentOf(opened) : content,
      study: opened,
      brief,
      inputs: current,
      files: {},
      opened: start,
      saved: mark,
      start: first,
      part: found.part,
      ...numbered(variantsOf(found), written)
    }
  if (!tried) return gathered(house)
  const from = readStudy(tried.on, false).current,
    earlier = first && changesBetween(first.inputs, from).length ? first : undefined
  return gathered({
    ...house,
    start: { inputs: from, files: {} },
    trial: { setting: tried.setting, stage: 'run', from, to: current, earlier }
  })
}
/**
 * The houses of a tab of an earlier version of the page: that of the visitor was number 1 there, and those that it had
 * replaced had the same number.
 */
export function renumbered(houses: House[], shownId: number) {
  const list = houses.map(house => {
      // A declaration could once be written over the example.
      const own = !house.id && !isExample(house.inputs) && (isDescribed(house.inputs) || isDeclaration(house.inputs))
      if (!house.id && !own) return { was: house.id, house }
      return {
        was: house.id,
        house: {
          ...house,
          id: house.id > 1e9 ? house.id : newId(),
          origin: house.origin === 'own' ? ('declaration' as const) : house.origin
        }
      }
    }),
    now = list.find(({ was }) => was === shownId) ?? list[0],
    all = list.map(({ house }) => house),
    // Two houses can have had number 0, when a changed example was replaced: the first one is the example.
    example = all.find(({ id }) => !id) ?? { ...firstHouse(), opened: firstMark },
    others = all
      .filter(house => house !== example)
      .map(house => (house.id ? house : { ...house, id: newId(), origin: 'link' as const }))
  return {
    houses: [example, ...others],
    house: now && now.house !== example ? (others.find(house => house.inputs === now.house.inputs)?.id ?? 0) : 0
  }
}

// ---- The list
/**
 * What this tab last read or wrote of each house, and what it had on screen of it then: only what differs from it is
 * written, so that two tabs can both write.
 */
const known = new Map<number, { item: Written; view: string }>()
const learn = (item: Written, view = viewOf(item)) => known.set(item.id, { item, view })
/** The list as this tab last saw it. */
let seen: string | null = null
/** On the list no house says what was on screen: that is of a tab. */
const listed = (house: House) => write(house, opening, true)
const onShelf = (): Written[] => {
  const list = JSON.parse(localStorage.getItem(shelf) ?? 'null') as Shelf | null
  return list?.format === format ? list.houses : []
}
/** A house that cannot be read stays where it is, for a version of the page that can. */
const readAll = (list: readonly Written[]) =>
  list.flatMap(item => {
    try {
      return [read(item)]
    } catch {
      return []
    }
  })
const isNew = (item: Written) => {
  const last = known.get(item.id)
  return isUnwritten(item, last?.item, last?.view)
}
/** Writes what changed on the list in this tab. Throws when the browser does not take it. */
function keepList(houses: readonly House[]) {
  const now = houses.map(listed),
    changed = now.filter(isNew),
    here = new Set(now.map(({ id }) => id)),
    gone = [...known.keys()].filter(id => !here.has(id))
  if (!changed.length && !gone.length) return
  const mine = new Set([...changed.map(({ id }) => id), ...gone]),
    rest = onShelf().filter(({ id }) => !mine.has(id)),
    next: Shelf = { format, houses: [...rest, ...changed] }
  if (next.houses.length) makeRoom(shelf, JSON.stringify(next))
  else localStorage.removeItem(shelf)
  seen = localStorage.getItem(shelf)
  for (const id of gone) known.delete(id)
  for (const item of changed) learn(item)
}
/** When there is no room left, the houses that were removed go first, the oldest before the others. */
function makeRoom(place: string, text: string) {
  for (;;)
    try {
      return localStorage.setItem(place, text)
    } catch (error) {
      if (!localStorage.getItem(bin)) throw error
      state.removed = state.removed.slice(0, -1)
      try {
        keepBin()
      } catch {
        localStorage.removeItem(bin)
      }
    }
}
/** The numbers of the removed houses that this tab last read or wrote. */
let binned = new Set<number>()
const inBin = (): Written[] => {
  const list = JSON.parse(localStorage.getItem(bin) ?? 'null') as Shelf | null
  return list?.format === format ? list.houses.filter(({ when = 0 }) => Date.now() - when < days * 864e5) : []
}
/** Writes what was removed here, and what was put back, beside what other tabs removed. */
function keepBin() {
  const now = new Set(state.removed.map(({ house }) => house.id))
  if (now.size === binned.size && [...now].every(id => binned.has(id))) return
  const rest = inBin().filter(({ id }) => !binned.has(id) && !now.has(id)),
    houses = [...state.removed.map(({ house, when }) => ({ ...listed(house), when })), ...rest]
  binned = now
  if (houses.length) localStorage.setItem(bin, JSON.stringify({ format, houses } satisfies Shelf))
  else localStorage.removeItem(bin)
}
function readBin() {
  try {
    const here = new Set(state.houses.map(({ id }) => id))
    state.removed = inBin().flatMap(item => {
      const [house] = here.has(item.id) ? [] : readAll([item])
      return house ? [{ house, when: item.when ?? 0 }] : []
    })
    binned = new Set(state.removed.map(({ house }) => house.id))
  } catch {
    /* there is none */
  }
}
/** What another tab did to the list. Of the house on screen both changes are kept where they go together. */
function follow() {
  try {
    const raw = localStorage.getItem(shelf)
    if (raw === seen) return
    seen = raw
    const list = onShelf(),
      there = new Set(list.map(({ id }) => id)),
      gone = [...known.keys()].filter(id => !there.has(id)),
      houses = readAll(list).filter(house => {
        const last = known.get(house.id)?.item,
          item = listed(house)
        return !last || !sharesAll(last, item) || viewOf(last) !== viewOf(item)
      }),
      others = houses.filter(({ id }) => id !== state.house),
      away = gone.filter(id => id !== state.house),
      theirs = houses.find(({ id }) => id === state.house)
    takeIn(others, away)
    for (const id of away) known.delete(id)
    for (const house of others) learn(listed(house))
    if (others.length || away.length) forget([...others.map(({ id }) => id), ...away])
    if (theirs) join(theirs)
    // It is written again as soon as it is changed here.
    if (gone.includes(state.house)) state.told = { what: 'taken' }
    if (gone.length || houses.length) draw()
  } catch {
    /* it stays as it is here */
  }
}
function join(theirs: House) {
  const before = known.get(theirs.id),
    base = before && read(before.item),
    mine = openHouses().find(({ id }) => id === theirs.id)!,
    house = merged(base, mine, theirs)
  // What the other tab has on screen changes nothing here.
  learn(listed(theirs), before?.view ?? '')
  if (sharesAll(listed(house), listed(mine))) return
  show(house)
  state.told = { what: 'elsewhere' }
}

/** Writes the houses down. Gives what it had to leave out, and the houses that a closed tab would lose. */
function keep(): Pick<typeof state, 'unkept' | 'unsafe'> {
  // Another tab may have written since: its changes are not to be written over.
  follow()
  // A trial whose year is not there yet leaves no trace, here as in `openHouses`.
  const { trial } = state,
    asked = trial?.stage === 'done' ? trial : undefined,
    houses = openHouses()
      .map(house => (house.id === state.house ? { ...house, trial: asked } : house))
      .filter(house => !isBlank(house)),
    own = houses.filter(({ id }) => id)
  let list = true
  try {
    keepList(own)
  } catch {
    list = false
  }
  try {
    keepBin()
  } catch {
    /* the way back is there for as long as this tab */
  }
  // On the list a house is safe. The example has no place there.
  const loose = list ? [] : own.filter(house => isNew(listed(house)) && holdsWork(house)),
    unsafe = loose.map(({ id }) => id)
  try {
    // Nothing to find again: the page opens as it does for anybody.
    if (!own.length && untouched(houses.find(({ id }) => !id)!)) {
      sessionStorage.removeItem(key)
      dropYear()
      return { unkept: '', unsafe: [] }
    }
    // Where there is no list, this tab keeps them all.
    const here = houses.filter(({ id }) => !list || !id || id === state.house),
      session: Session = {
        format,
        link: location.hash,
        house: here.some(({ id }) => id === state.house) ? state.house : 0,
        houses: here.map(house => write(house, state))
      }
    const text = JSON.stringify(session)
    try {
      sessionStorage.setItem(key, text)
    } catch {
      // The house matters more than its year, which can be calculated again.
      dropYear()
      sessionStorage.setItem(key, text)
    }
    // While the next year is on its way, the one on screen is that of the house before.
    if (!stale()) void keepYear(state.run)
    return { unkept: unsafe.length ? 'tab' : '', unsafe }
  } catch {
    // An older copy would bring back a house that has changed since.
    try {
      sessionStorage.removeItem(key)
    } catch {
      /* there is no storage at all */
    }
    const changed = houses.filter(({ id }) => !id).filter(holdsWork)
    unsafe.push(...changed.map(({ id }) => id))
    return { unkept: unsafe.length ? 'all' : '', unsafe }
  }
}
/** Nothing is lost without a word: see the note in houses.ts. */
function keepOrSay() {
  const { unkept, unsafe } = keep()
  if (unkept === state.unkept && unsafe.join() === state.unsafe.join()) return
  Object.assign(state, { unkept, unsafe })
  draw()
}
let timer: ReturnType<typeof setTimeout> | undefined
/** Writes the houses down shortly after each change, and when the page goes. */
export const keepLater = () => {
  clearTimeout(timer)
  timer = setTimeout(keepOrSay, 400)
}
export function keepOnLeaving() {
  addEventListener('storage', event => {
    // A phone can bring back a page that slept, so the list is read as it is now.
    if (event.key === shelf || event.key === null) follow()
    if (event.key === bin) {
      readBin()
      draw()
    }
  })
  addEventListener('pagehide', keep)
  // The browser asks before it lets go of a house that is written nowhere.
  addEventListener('beforeunload', event => {
    if (keep().unkept) event.preventDefault()
  })
}

/** Puts the list of the visitor's houses beside the example. */
function restoreList() {
  try {
    const houses = readAll(onShelf())
    for (const house of houses) learn(listed(house))
    seen = localStorage.getItem(shelf)
    takeIn(houses)
    readBin()
  } catch {
    /* there is no list */
  }
}
/**
 * Brings back the list, and what was on screen in this tab. Gives the link that the tab came from, or nothing when it is
 * a new one.
 */
export function restoreSession() {
  restoreList()
  try {
    const session = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Session | null
    if (session?.format !== format) return
    const now = session.houses.find(({ id }) => id === session.house)
    if (!now) return
    const { houses, house } = renumbered([...session.houses, ...(session.replaced ?? [])].map(read), session.house),
      here = new Set(houses.map(({ id }) => id)),
      { figure, near, hour, period = 'year' } = now.saved
    Object.assign(state, { fig: figure, near, hour: hour ?? undefined, period })
    reopen([...houses, ...state.houses.filter(({ id }) => !here.has(id))], house)
    state.told = { what: 'restored' }
    return session.link
  } catch {
    return
  }
}
