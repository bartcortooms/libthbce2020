// What a reload finds again: the open houses of this tab, kept by the browser until the tab closes. Weather files and
// the original XML of a study are never written. When the storage is full or refused the page works without it.
import { state, openHouses, reopen } from './store.ts'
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
}
interface Session {
  format: typeof format
  /** The address the page was opened with: a reload does not open its link again. */
  link: string
  house: number
  houses: Written[]
}

function write({ id, origin, name, content, inputs, before, from, study }: House): Written {
  const start = before ?? from,
    { fig, near, hour, period } = state
  const saved = snapshot(false, {
    inputs,
    before: start && ({ inputs: start.inputs } as House['before']),
    fig,
    near,
    hour,
    period
  })
  if (!study) return { id, origin, name, content, saved }
  const { buildings, position, settings, last, example } = study
  // The declaration is written once: the content is made from it again.
  return { id, origin, name, saved, study: { buildings, position, settings, last, example } }
}
function read({ id, origin, name, content = '', saved, study }: Written): House {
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
    from: reference ? { inputs: reference, files: {} } : undefined
  }
}

function keep() {
  try {
    const houses = openHouses()
    if (houses.length === 1 && untouched(houses[0])) return sessionStorage.removeItem(key)
    const session: Session = { format, link: location.hash, house: state.house, houses: houses.map(write) }
    sessionStorage.setItem(key, JSON.stringify(session))
  } catch {
    // An older copy would bring back a house that has changed since.
    try {
      sessionStorage.removeItem(key)
    } catch {
      /* there is no storage at all */
    }
  }
}
let timer: ReturnType<typeof setTimeout> | undefined
/** Writes the houses down shortly after each change, and when the page goes. */
export const keepLater = () => {
  clearTimeout(timer)
  timer = setTimeout(keep, 400)
}
export const keepOnLeaving = () => addEventListener('pagehide', keep)

/** Brings the houses of this tab back. Gives the link they came from, or nothing when there is nothing to find. */
export function restoreSession() {
  try {
    const session = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Session | null
    if (session?.format !== format) return
    const houses = session.houses.map(read),
      now = session.houses.find(({ id }) => id === session.house)
    if (houses[0]?.origin !== 'own' || !now) return
    const { figure, near, hour, period = 'year' } = now.saved
    Object.assign(state, { fig: figure, near, hour: hour ?? undefined, period })
    reopen(houses, session.house)
    state.told = { what: 'restored' }
    return session.link
  } catch {
    return
  }
}
