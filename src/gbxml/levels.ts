// The levels that hold rooms, and what of a wall belongs to each. All of this is our own choice: the schema has levels, but says
// nothing of a wall that stands across two of them.
import { between, planeOf } from './geometry.js'
import type { Model, Space, Storey } from './model.js'
import type { Notes } from './notes.js'
import type { XYZ } from './types.js'

export interface Level extends Storey { spaces: Space[]; label: string }

/** Two floors of a building are at least this far apart. */
const storeyM = 1.8
/** Rooms without a level lie on the same one when their floors differ by less than this. */
const sameM = 1.2

const lowest = (space: Space) => Number.isFinite(space.low) ? space.low : space.drawn[0]?.[2] ?? 0
function made(spaces: readonly Space[]): Level[] {
  const levels: Level[] = []
  for (const space of [...spaces].sort((a, b) => lowest(a) - lowest(b))) {
    const last = levels.at(-1)
    if (last && lowest(space) - last.elevation < sameM) last.spaces.push(space)
    else levels.push({ id: undefined, name: '', elevation: lowest(space), spaces: [space], label: String(levels.length) })
  }
  return levels
}
export function levelsOf({ storeys, spaces }: Model, notes: Notes): Level[] {
  const levels: Level[] = storeys.map((storey, i) => ({ ...storey, spaces: [], label: storey.id ?? (storey.name || String(i)) })).sort((a, b) => a.elevation - b.elevation)
  if (!levels.length) {
    const own = made([...spaces.values()])
    notes.add('doubt', 'LEVELS_MADE', { count: own.length })
    return own
  }
  let astray = 0
  for (const space of spaces.values()) {
    const said = levels.find(({ id }) => id !== undefined && id === space.storey)
    if (!said) astray++
    ;(said ?? levels.filter(({ elevation }) => elevation <= lowest(space) + sameM).at(-1) ?? levels[0]!).spaces.push(space)
  }
  if (astray) notes.add('doubt', 'LEVELS_MADE', { count: astray })
  const used = levels.filter(level => level.spaces.length)
  for (const level of levels) if (!level.spaces.length) notes.add('left-out', 'LEVELS_WITHOUT_ROOMS', { name: level.name || level.label })
  used.forEach((level, i) => {
    const step = i ? level.elevation - used[i - 1]!.elevation : Infinity
    if (step < storeyM) notes.add('doubt', 'LEVELS_CLOSE', { level: level.label, metres: step })
  })
  return used
}

/** A part of a wall lower than this, and lower than half of the wall, stays with the level that has the rest. */
const leastPart = 0.5
/** The parts of a wall by level. Together they have its whole area. */
export function byLevel(points: XYZ[], low: number, high: number, levels: readonly Level[]): { level: number; points: XYZ[]; areaM2: number }[] {
  const bottom = (i: number) => i ? levels[i]!.elevation : -Infinity, top = (i: number) => levels[i + 1]?.elevation ?? Infinity
  const share = (i: number) => Math.min(high, top(i)) - Math.max(low, bottom(i))
  const held = levels.map((_, i) => i).filter(i => share(i) >= Math.min(leastPart, (high - low) / 2))
  if (held.length < 2) return [{ level: held[0] ?? 0, points, areaM2: planeOf(points).areaM2 }]
  return held.map((i, k) => {
    const part = between(points, k ? bottom(i) : -Infinity, k < held.length - 1 ? bottom(held[k + 1]!) : Infinity)
    return { level: i, points: part, areaM2: planeOf(part).areaM2 }
  }).filter(({ areaM2 }) => areaM2 > 1e-4)
}
export const nearestLevel = (levels: readonly Level[], z: number) =>
  levels.reduce((best, { elevation }, i) => Math.abs(elevation - z) < Math.abs(levels[best]!.elevation - z) ? i : best, 0)
