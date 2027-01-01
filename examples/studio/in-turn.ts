import type { YearStep } from './types.ts'

export type Sharing = (share: number, hour: number) => void
/** How much of several years in a row is calculated, from 0 to 1, with the hour of the one under way. It never goes back. */
export function inTurn(years: number, tell: Sharing) {
  let finished = 0,
    share = 0
  return ({ completed, total, hour = completed }: Pick<YearStep, 'completed' | 'total' | 'hour'>) => {
    share = Math.max(share, Math.min(1, (finished + completed / total) / years))
    if (completed === total) finished++
    tell(share, hour)
  }
}
