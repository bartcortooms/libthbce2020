// The houses that the browser keeps. The list of the visitor's houses stays on this device, for every tab and the next visit.
// What is on screen, with the example, is kept for this tab alone. Weather files and the original XML of a study are never
// written. When the storage is full or refused the page works without it, and says what a reload would lose.
import { changesBetween } from './changes.ts'
import { isExample } from './example-house.ts'
import { firstMark, holdsWork, newId, openHouses, reopen, takeIn, variantsOf } from './house-list.ts'
import { isDeclaration, isDescribed } from './house-kind.ts'
import { dropYear, keepYear } from './kept-year.ts'
import { draw, firstHouse, opening, state } from './store.ts'
import { firstOf } from './variants.ts'
import { contentOf } from './rsee.ts'
import { jsonOf } from './study-read.ts'
import { untouched } from './houses.ts'
import { readStudy, snapshot } from './studies.ts'
import type { House, Inputs, OpenedStudy, Origin, Setting } from './types.ts'
import type { Study } from './studies.ts'

const key = 'atelier.session',
  /** The list of the visitor's houses. */
  shelf = 'atelier.houses',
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
function write(house: House, { fig, near, hour, period }: Look): Written {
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
      variant
    } = house,
    label = { id, origin, name, used, given, nth },
    written = (now: Inputs) => snapshot(false, { inputs: now, start: undefined, fig, near, hour, period }),
    saved = snapshot(false, { inputs, start: firstOf(house), fig, near, hour, period, variants, variant }),
    tried = trial && { setting: trial.setting, on: written(trial.from) }
  if (!study) return { ...label, content, saved, start: opened, mark, trial: tried, brief }
  const { buildings, position, settings, permit, last, equipment, example } = study
  // The declaration is written once: the content is made from it again.
  return {
    ...label,
    saved,
    start: opened,
    mark,
    trial: tried,
    study: { buildings, position, settings, permit, last, equipment, example }
  }
}
/** A house as it is found again. Its years are to be calculated. */
function read(written: Written): House {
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
      ...variantsOf(found)
    }
  if (!tried) return house
  const from = readStudy(tried.on, false).current,
    earlier = first && changesBetween(first.inputs, from).length ? first : undefined
  return {
    ...house,
    start: { inputs: from, files: {} },
    trial: { setting: tried.setting, stage: 'run', from, to: current, earlier }
  }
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
/** What this tab last read or wrote of each house: only what differs from it is written, so that two tabs can both write. */
const known = new Map<number, string>()
/** On the list no house says what was on screen: that is of a tab. */
const listed = (house: House) => write(house, opening)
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
/** Writes what changed on the list in this tab. Throws when the browser does not take it. */
function keepList(houses: readonly House[]) {
  const now = new Map(houses.map(house => [house.id, listed(house)])),
    text = new Map([...now].map(([id, item]) => [id, JSON.stringify(item)])),
    changed = [...now.values()].filter(({ id }) => known.get(id) !== text.get(id)),
    gone = [...known.keys()].filter(id => !now.has(id))
  if (!changed.length && !gone.length) return
  const mine = new Set([...changed.map(({ id }) => id), ...gone]),
    rest = onShelf().filter(({ id }) => !mine.has(id)),
    next: Shelf = { format, houses: [...rest, ...changed] }
  if (next.houses.length) localStorage.setItem(shelf, JSON.stringify(next))
  else localStorage.removeItem(shelf)
  known.clear()
  for (const [id, item] of text) known.set(id, item)
}
/** What another tab did to the list. */
function follow() {
  try {
    const list = onShelf(),
      there = new Set(list.map(({ id }) => id)),
      gone = [...known.keys()].filter(id => !there.has(id)),
      houses = readAll(list).filter(house => known.get(house.id) !== JSON.stringify(listed(house)))
    if (!gone.length && !houses.length) return
    takeIn(houses, gone)
    for (const id of gone) if (id !== state.house) known.delete(id)
    for (const house of houses) if (house.id !== state.house) known.set(house.id, JSON.stringify(listed(house)))
    draw()
  } catch {
    /* it stays as it is here */
  }
}

/** Writes the houses down. Gives what it had to leave out. */
function keep(): typeof state.unkept {
  // A trial whose year is not there yet leaves no trace, here as in `openHouses`.
  const { trial } = state,
    asked = trial?.stage === 'done' ? trial : undefined,
    houses = openHouses().map(house => (house.id === state.house ? { ...house, trial: asked } : house)),
    own = houses.filter(({ id }) => id)
  let list = true
  try {
    keepList(own)
  } catch {
    list = false
  }
  try {
    // Nothing to find again: the page opens as it does for anybody.
    if (!own.length && untouched(houses.find(({ id }) => !id)!)) {
      sessionStorage.removeItem(key)
      dropYear()
      return ''
    }
    // Where there is no list, this tab keeps them all.
    const here = houses.filter(({ id }) => !list || !id || id === state.house),
      session: Session = {
        format,
        link: location.hash,
        house: state.house,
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
    // A house on trial comes back as a question, on the house before it.
    void keepYear(state.run)
    return ''
  } catch {
    // An older copy would bring back a house that has changed since.
    try {
      sessionStorage.removeItem(key)
    } catch {
      /* there is no storage at all */
    }
    // On the list a house is safe, but for the example, which has no place there.
    return houses.some(house => holdsWork(house) && !(list && house.id)) ? 'all' : ''
  }
}
/** Nothing is lost without a word: see the note in houses.ts. */
function keepOrSay() {
  const unkept = keep()
  if (unkept === state.unkept) return
  state.unkept = unkept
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
    if (event.key === shelf) follow()
  })
  addEventListener('pagehide', keep)
  // The browser asks before it lets go of a house that is written nowhere.
  addEventListener('beforeunload', event => {
    if (keep() === 'all') event.preventDefault()
  })
}

/** Puts the list of the visitor's houses beside the example. */
function restoreList() {
  try {
    const houses = readAll(onShelf())
    for (const house of houses) known.set(house.id, JSON.stringify(listed(house)))
    takeIn(houses)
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
