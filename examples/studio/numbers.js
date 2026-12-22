// Under the picture: the same thing as numbers. Each view has its account, which adds up to the figure, and beside it
// where the ceiling or the limit comes from. What only some readers want waits in rows to open.
import { h, el, fill } from './dom.js'
import { L } from './i18n.js'
import { state, shown, reference, observation } from './store.js'
import { available } from './stage.js'
import { yearOfNeed, threeDaysOfNeed, hourOfNeed } from './numbers-need.js'
import { yearOfHeat, threeDaysOfHeat, hourOfHeat } from './numbers-heat.js'
import { yearOfEnergy, threeDaysOfEnergy, hourOfEnergy } from './numbers-energy.js'

const views = {
  bbio: [yearOfNeed, threeDaysOfNeed, hourOfNeed],
  dh: [yearOfHeat, threeDaysOfHeat, hourOfHeat],
  cep: [yearOfEnergy, threeDaysOfEnergy, hourOfEnergy]
}

export function renderNumbers() {
  const root = el('numbers'),
    run = shown(),
    { fig, near, hour } = state
  root.hidden = fig === 'what' || !run || !available(run, fig)
  if (root.hidden) return root.replaceChildren()
  const other = reference(),
    before = other && available(other, fig) ? other : undefined
  fill(
    root,
    h('h2', L('Le calcul derrière l’image', 'The calculation behind the picture')),
    views[fig][near](run, before, hour, near === 2 ? observation() : undefined)
  )
}
