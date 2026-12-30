// The picture as numbers, in its place. Each view has its account, which adds up to the figure, and beside it
// where the ceiling or the limit comes from. What only some readers want waits in rows to open.
import { show } from './live.ts'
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

/** One node that stays: stage.ts puts it in the place of the picture, and what was opened in it stays open. */
export const accounts = document.createElement('section')
accounts.id = 'numbers'
export function renderNumbers() {
  const root = accounts,
    run = shown(),
    { fig, near, hour } = state
  // The hours of a day can arrive when the figure on screen is one that this building does not have.
  if (!run || !available(run, fig as Figure)) return
  const other = reference(),
    before = other && available(other, fig as Figure) ? other : undefined
  show(
    root,
    fromPicture(),
    endLine(run.inputs),
    views[fig as Figure][near](run as never, before as never, hour!, near === 2 ? observation() : undefined)
  )
}
