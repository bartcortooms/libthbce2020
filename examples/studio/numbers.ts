// Under the picture: the same thing as numbers. Each view has its account, which adds up to the figure, and beside it
// where the ceiling or the limit comes from. What only some readers want waits in rows to open.
import { h, fill } from './dom.ts'
import { L } from './i18n.ts'
import { state, shown, reference, observation } from './store.ts'
import { fromPicture } from './first-screen.ts'
import { available } from './figures.ts'
import { endLine } from './ends.ts'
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

/** The accounts live beside the picture: see side.ts, which puts this node there. */
export const accounts = h('section#numbers')
export function renderNumbers() {
  const root = accounts,
    run = shown(),
    { fig, near, hour } = state
  if (state.beside !== 'calc') return
  if (!run || !available(run, fig))
    return fill(
      root,
      h(
        'p.lead',
        L(
          'Pas de calcul à montrer pour ce chiffre : l’image dit pourquoi.',
          'No calculation to show for this figure: the picture says why.'
        )
      )
    )
  const other = reference(),
    before = other && available(other, fig as Figure) ? other : undefined
  fill(
    root,
    fromPicture(),
    endLine(run.inputs),
    views[fig as Figure][near](run as never, before as never, hour!, near === 2 ? observation() : undefined)
  )
}
