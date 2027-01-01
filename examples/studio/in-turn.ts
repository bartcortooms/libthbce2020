import type { Progress } from '../../dist/index.js'

/** How much of several years in a row is calculated, from 0 to 1. It never goes back. */
export function inTurn(years: number, tell: (share: number) => void) {
  let finished = 0,
    share = 0
  return ({ completed, total }: Pick<Progress, 'completed' | 'total'>) => {
    share = Math.max(share, Math.min(1, (finished + completed / total) / years))
    if (completed === total) finished++
    tell(share)
  }
}
