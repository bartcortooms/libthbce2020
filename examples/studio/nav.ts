// Back steps through the figure, the house, the companion and the description. A moment or a choice is not a step.
import { state, go, show } from './store.ts'
import { phone } from './screen.ts'
import type { View } from './types.ts'

interface Step {
  house: number
  fig: View['fig']
  beside: View['beside']
  describing: boolean
  drawing: boolean
  open: boolean
}
const where = (): Step => ({
  house: state.house,
  fig: state.fig,
  beside: state.beside,
  describing: state.describing,
  drawing: state.drawing,
  open: phone() && state.sheet === 'house'
})
const words = { bbio: 'bbio', dh: 'dh', cep: 'cep' },
  beside = { '': 'image', change: 'changer', calc: 'calcul' }
const address = (step: Step) =>
  '#/' +
  [
    step.house ? 'ma-maison' : 'exemple',
    step.describing ? 'decrire' : '',
    step.drawing ? 'plan' : '',
    words[step.fig],
    beside[step.beside]
  ]
    .filter(Boolean)
    .join('/')
const { hash } = globalThis.location ?? { hash: '' }
/** The figure and the companion that an address names. */
export function readAddress() {
  if (!hash.startsWith('#/')) return
  const parts = hash.slice(2).split('/'),
    fig = (['bbio', 'dh', 'cep'] as const).find(key => parts.includes(key)),
    next = (['', 'change', 'calc'] as const).find(key => parts.includes(beside[key]))
  Object.assign(state, fig ? { fig } : {}, next === undefined ? {} : { beside: next })
}
let last = ''
/** After each drawing: another step is another entry, another moment is written into the one that is there. */
export function keepStep() {
  const step = where(),
    now = JSON.stringify(step),
    { near, hour, period } = state,
    entry = { step, moment: { near, hour, period } }
  // The link of a study keeps its address until the visitor goes somewhere.
  if (!last || now === last) history.replaceState(entry, '', last || !location.hash ? address(step) : undefined)
  else history.pushState(entry, '', address(step))
  last = now
}
addEventListener('popstate', ({ state: entry }) => {
  if (!entry?.step) return
  const { house, fig, beside, describing, drawing = false, open } = entry.step as Step
  if (house !== state.house && state.houses.some(({ id }) => id === house)) show(house)
  Object.assign(state, entry.moment)
  // The step on screen is that of the entry: nothing new is written.
  go({ fig, beside, describing, drawing, panel: '', sheet: open ? 'house' : '' })
  last = JSON.stringify(where())
})
