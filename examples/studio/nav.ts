// Back steps through the figure, the house, the picture or its calculation, and the description. A moment or a choice is not a step.
import { show } from './house-list.ts'
import { state, go } from './store.ts'
import { phone } from './screen.ts'
import { correctHouse, described } from './variant-acts.ts'
import type { View } from './types.ts'

interface Step {
  house: number
  fig: View['fig']
  view: View['view']
  describing: boolean
  drawing: boolean
  comparing: boolean
  /** A description of the plan of one variant, and not of the house. */
  ofVariant?: boolean
  open: boolean
}
const where = (): Step => ({
  house: state.house,
  fig: state.fig,
  view: state.view,
  describing: state.describing,
  drawing: state.drawing,
  comparing: state.comparing,
  ofVariant: state.describing && state.variant !== undefined,
  open: phone() && state.sheet === 'house'
})
const words = { bbio: 'bbio', dh: 'dh', cep: 'cep' },
  views = { image: 'image', week: 'semaine', calc: 'calcul', changes: 'changements' }
const address = (step: Step) =>
  '#/' +
  [
    step.house ? 'ma-maison' : 'exemple',
    step.describing ? 'decrire' : '',
    step.drawing ? 'plan' : '',
    step.comparing ? 'comparer' : '',
    words[step.fig],
    views[step.view]
  ]
    .filter(Boolean)
    .join('/')
const { hash } = globalThis.location ?? { hash: '' }
/** The figure, and what is shown of it, that an address names. */
export function readAddress() {
  if (!hash.startsWith('#/')) return
  const parts = hash.slice(2).split('/'),
    fig = (['bbio', 'dh', 'cep'] as const).find(key => parts.includes(key))
  const view = (['week', 'calc', 'changes'] as const).find(key => parts.includes(views[key]))
  Object.assign(state, fig ? { fig } : {}, view ? { view } : {})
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
  const { house, fig, view, describing, drawing = false, comparing = false, ofVariant, open } = entry.step as Step
  if (house !== state.house && state.houses.some(({ id }) => id === house)) show(house)
  Object.assign(state, entry.moment)
  if (state.describing && !describing) described()
  if (describing && !state.describing && !ofVariant && state.variant !== undefined) correctHouse()
  // The step on screen is that of the entry: nothing new is written.
  go({ fig, view, describing, drawing, comparing, panel: '', sheet: open ? 'house' : '' })
  last = JSON.stringify(where())
})
