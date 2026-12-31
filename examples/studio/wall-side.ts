// Which side of the masonry of a described house has the insulation of its walls. One answer changes several things together:
// the junctions, the edges of the windows, where the glass stands, and usually the inertia. The values and their sources:
// docs/studio/own-house.md, "Walls insulated on the outside".
import { describedBy } from './own.ts'
import type { Inputs, Patch } from './types.ts'

export type WallSide = 'inside' | 'outside'
export const wallSides: readonly WallSide[] = ['inside', 'outside']
/** Light walls have their insulation in the frame. The values of both sides are those of masonry. */
export const isLight = ({ inertia }: Pick<Inputs, 'inertia'>) => inertia <= 2
/** Whether the calculation takes the values of insulation outside. The answer of a light house waits without effect. */
export const outsideOf = (inputs: Pick<Inputs, 'inertia' | 'wallSide'>) =>
  inputs.wallSide === 'outside' && !isLight(inputs)

/**
 * The inertia class with the masonry on the other side. A wall insulated outside has 5 points and one insulated inside 1
 * (Annexe IV §6.4.1.2.4, Table 97, more than 0.9 m² of wall for each m² of floor). Those 4 points make every medium class
 * a heavy one (Table 100). A light class is never the result: it would take the choice away.
 */
export const classWith = ({ inertia }: Pick<Inputs, 'inertia'>, side: WallSide) =>
  side === 'outside' ? Math.min(5, inertia + 1) : Math.max(3, inertia - 1)
/** The change to a side. The inertia follows only while nobody has chosen it. */
export function toSide(inputs: Inputs, wallSide: WallSide): Patch {
  const known = describedBy(inputs).own.decided?.includes('inertia')
  return wallSide === inputs.wallSide || known || isLight(inputs)
    ? { wallSide }
    : { wallSide, inertia: classWith(inputs, wallSide) }
}
/** Whether the inertia changed as it does with the side, so that both are one change. */
export const heavierBySide = (before: Inputs, after: Inputs) =>
  before.wallSide !== after.wallSide &&
  before.inertia !== after.inertia &&
  after.inertia === classWith(before, after.wallSide)
