// Under the picture: the same thing as numbers. Each view has its account, which adds up to the figure, and beside it
// where the ceiling or the limit comes from. What only some readers want waits in rows to open.
import { h, el, fill } from './dom.ts'
import { L } from './i18n.ts'
import { state, shown, reference, observation } from './store.ts'
import { available } from './figures.ts'
import { yearOfNeed, threeDaysOfNeed, hourOfNeed } from './numbers-need.ts'
import { yearOfHeat, threeDaysOfHeat, hourOfHeat } from './numbers-heat.ts'
import { yearOfEnergy, threeDaysOfEnergy, hourOfEnergy } from './numbers-energy.ts'
import type { Figure, HourRecord } from './types.ts'
import type { Child } from './dom.ts'

/** A view takes the year of its own figure. `available` has checked it. */
type View = (run: never, before: never, hour: number, record: HourRecord | undefined) => Child
const views: Record<Figure, View[]> = {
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
    before = other && available(other, fig as Figure) ? other : undefined
  fill(
    root,
    h('h2', L('Le calcul derrière l’image', 'The calculation behind the picture')),
    views[fig as Figure][near](run as never, before as never, hour!, near === 2 ? observation() : undefined)
  )
}
