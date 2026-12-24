// What a reload finds again: the open houses of this tab, kept by the browser until the tab closes. Weather files and
// the original XML of a study are never written. When the storage is full or refused the page works without it, and
// says what a reload would lose.
import { state, draw, holdsWork, onTwoPlaces, openHouses, reopen } from './store.ts'
import { contentOf, jsonOf } from './rsee.ts'
import { untouched } from './houses.ts'
import { readStudy, snapshot } from './studies.ts'
import type { House, OpenedStudy, Origin } from './types.ts'
import type { Study } from './studies.ts'

const key = 'atelier.session',
  format = 1
/** A house as it is written: the format of a saved file, and what its study said. */
interface Written {
  id: number
  origin: Origin
  name: string
  content?: string
  saved: Study
  study?: Omit<OpenedStudy, 'text' | 'json'>
  start?: string | undefined
  mark?: string | undefined
}
interface Session {
  format: typeof format
  /** The address the page was opened with: a reload does not open its link again. */
  link: string
  house: number
  houses: Written[]
  /** What was replaced and can still be taken back. */
  replaced?: Written[]
}

function write({
  id,
  origin,
  name,
  content,
  inputs,
  before,
  from,
  study,
  trial,
  start: first,
  saved: mark
}: House): Written {
  const start = trial?.origin.before ?? before ?? from,
    { fig, near, hour, period } = state
  const saved = snapshot(false, {
    inputs,
    before: start && ({ inputs: start.inputs } as House['before']),
    fig,
    near,
    hour,
    period
  })
  if (!study) return { id, origin, name, content, saved, start: first, mark }
  const { buildings, position, settings, last, example } = study
  // The declaration is written once: the content is made from it again.
  return { id, origin, name, saved, start: first, mark, study: { buildings, position, settings, last, example } }
}
function read({ id, origin, name, content = '', saved, study, start, mark }: Written): House {
  const { current, reference } = readStudy(saved, false),
    opened = study && { ...study, text: undefined, json: jsonOf(study.last.declaration) }
  return {
    id,
    origin,
    name,
    content: opened ? contentOf(opened) : content,
    study: opened,
    inputs: current,
    files: {},
    start,
    saved: mark,
    from: reference ? { inputs: reference, files: {} } : undefined
  }
}

/** Writes the houses down. Gives what it had to leave out. */
function keep(): typeof state.unkept {
  const houses = openHouses(),
    work = houses.some(holdsWork) ? 'all' : ''
  try {
    if (houses.length === 1 && untouched(houses[0]) && !state.told) {
      sessionStorage.removeItem(key)
      return ''
    }
    const session: Session = { format, link: location.hash, house: state.house, houses: houses.map(write) },
      replaced = state.told?.what === 'replaced' ? state.told.houses.map(write) : []
    try {
      sessionStorage.setItem(key, JSON.stringify({ ...session, replaced }))
      return ''
    } catch {
      // Too much to write: the two houses come first.
      sessionStorage.setItem(key, JSON.stringify(session))
      return replaced.length ? 'replaced' : ''
    }
  } catch {
    // An older copy would bring back a house that has changed since.
    try {
      sessionStorage.removeItem(key)
    } catch {
      /* there is no storage at all */
    }
    return work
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
  addEventListener('pagehide', keep)
  // The browser asks before it lets go of a house that is written nowhere.
  addEventListener('beforeunload', event => {
    if (keep() === 'all') event.preventDefault()
  })
}

/**
 * Brings the houses of this tab back, also those of an earlier version of the page, which kept a list of any length.
 * Gives the link they came from, or nothing when there is nothing to find. */
export function restoreSession() {
  try {
    const session = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Session | null
    if (session?.format !== format) return
    const now = session.houses.find(({ id }) => id === session.house)
    if (!now) return
    const { houses, house, left } = onTwoPlaces(session.houses.map(read), session.house),
      replaced = (session.replaced ?? []).map(read)
    const { figure, near, hour, period = 'year' } = now.saved
    Object.assign(state, { fig: figure, near, hour: hour ?? undefined, period })
    reopen(houses, house)
    state.told =
      left.length + replaced.length
        ? { what: 'replaced', houses: [...left, ...replaced], quiet: !left.length }
        : { what: 'restored' }
    return session.link
  } catch {
    return
  }
}
