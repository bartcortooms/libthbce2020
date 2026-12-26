// The houses that the browser keeps. The list of the visitor's houses stays on this device, for every tab and the next visit.
// What is on screen, with the example, is kept for this tab alone. Weather files and the original XML of a study are never
// written. When the storage is full or refused the page works without it, and says what a reload would lose.
import { changesBetween } from './changes.ts'
import { state, draw, holdsWork, opening, openHouses, renumbered, reopen, takeIn } from './store.ts'
import { contentOf } from './rsee.ts'
import { jsonOf } from './study-read.ts'
import { untouched } from './houses.ts'
import { readStudy, snapshot } from './studies.ts'
import type { House, OpenedStudy, Origin, Setting, Trial } from './types.ts'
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
function write(
  {
    id,
    origin,
    name,
    used,
    given,
    nth,
    content,
    inputs,
    before,
    from,
    study,
    brief,
    trial,
    start: first,
    saved: mark
  }: House,
  { fig, near, hour, period }: Look
): Written {
  const start = trial?.origin.before ?? trial?.origin.from ?? before ?? from,
    label = { id, origin, name, used, given, nth }
  const written = (house: Pick<House, 'inputs'>, reference?: Pick<House, 'inputs'>) =>
    snapshot(false, {
      inputs: house.inputs,
      before: reference && ({ inputs: reference.inputs } as House['before']),
      fig,
      near,
      hour,
      period
    })
  const saved = written({ inputs }, start),
    tried = trial && { setting: trial.setting, on: written({ inputs: trial.from }) }
  if (!study) return { ...label, content, saved, start: first, mark, trial: tried, brief }
  const { buildings, position, settings, permit, last, equipment, example } = study
  // The declaration is written once: the content is made from it again.
  return {
    ...label,
    saved,
    start: first,
    mark,
    trial: tried,
    study: { buildings, position, settings, permit, last, equipment, example }
  }
}
/** A trial as it is found again: the years of its houses are to be calculated. */
function readTrial({ setting, on }: NonNullable<Written['trial']>, { current, reference }: Study): Trial {
  const from = readStudy(on, false).current,
    earlier = reference && changesBetween(reference, from).length ? { inputs: reference, files: {} } : undefined
  return {
    setting,
    stage: 'run',
    from,
    to: current,
    origin: { inputs: from, files: {}, run: undefined, before: undefined, from: earlier }
  }
}
function read({
  id,
  origin,
  name,
  used,
  given,
  nth,
  content = '',
  saved,
  study,
  brief,
  start,
  mark,
  trial: tried
}: Written): House {
  const now = readStudy(saved, false),
    { current, reference } = now,
    trial = tried && readTrial(tried, now),
    opened = study && { ...study, text: undefined, json: jsonOf(study) }
  return {
    ...{ id, origin, name, used, given, nth },
    content: opened ? contentOf(opened) : content,
    study: opened,
    brief,
    inputs: current,
    files: {},
    start,
    saved: mark,
    trial,
    from: trial ? { inputs: trial.from, files: {} } : reference ? { inputs: reference, files: {} } : undefined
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
    sessionStorage.setItem(key, JSON.stringify(session))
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
