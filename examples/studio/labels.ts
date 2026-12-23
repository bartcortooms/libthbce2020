// Finds a place for the names in a picture whose shapes turn: each has some places to choose from, and takes the one
// that hides least. The same shapes always give the same places.
/** Left, top, right and bottom. */
export type Box = readonly [x0: number, y0: number, x1: number, y1: number]
/** A place for a name. `cost` says how much less it is wanted than the others. */
export interface Place {
  box: Box
  cost: number
}

export const shared = (a: Box, b: Box) =>
  Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]))
const grown = ([x0, y0, x1, y1]: Box, by: number): Box => [x0 - by, y0 - by, x1 + by, y1 + by]

/**
 * The best place for each name, by its rank among its places. `taken` is what no name should cover, `weigh` what a place
 * costs by itself. Names are placed one by one, then each in turn looks again at where the others came to stand.
 */
export function seat(names: Place[][], taken: Box[], weigh: (box: Box) => number, frame: Box): number[] {
  const chosen: number[] = [],
    costOf = ({ box, cost }: Place, self: number) => {
      const [x0, y0, x1, y1] = box,
        beyond = Math.max(0, frame[0] - x0, frame[1] - y0, x1 - frame[2], y1 - frame[3]),
        over = taken.reduce((sum, other) => sum + shared(box, other), 0),
        others = chosen.reduce((sum, rank, i) => sum + (i === self ? 0 : shared(grown(box, 2), names[i][rank].box)), 0)
      return cost + weigh(box) + over * 1.6 + others * 6 + (others ? 500 : 0) + (beyond ? 1e5 + beyond * 1e3 : 0)
    },
    choose = (places: Place[], i: number) => {
      const costs = places.map(place => costOf(place, i))
      chosen[i] = costs.indexOf(Math.min(...costs))
    }
  names.forEach(choose)
  // Looking back from the other end as well frees names that wait for one another.
  for (let round = 0; round < 3; round++) {
    for (let i = names.length - 1; i >= 0; i--) choose(names[i], i)
    names.forEach(choose)
  }
  // Two names that still stand on one another look for a pair of places together.
  names.forEach((places, i) => {
    for (let j = i + 1; j < names.length; j++) {
      if (!shared(places[chosen[i]].box, names[j][chosen[j]].box)) continue
      let least = Infinity,
        best = [chosen[i], chosen[j]]
      for (let a = 0; a < places.length; a++)
        for (let b = 0; b < names[j].length; b++) {
          ;[chosen[i], chosen[j]] = [a, b]
          const cost = costOf(places[a], i) + costOf(names[j][b], j)
          if (cost < least) [least, best] = [cost, [a, b]]
        }
      ;[chosen[i], chosen[j]] = best
    }
  })
  return chosen
}
