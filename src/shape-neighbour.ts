// Where a joined house stands against a side, when it does not end where the house ends. Plain geometry along one side, in metres
// from its first exterior corner. AMB-084.
const hair = 1e-6

/** AMB-084. The joined building, as seen from above. Without it the party wall covers its whole side, and gives no shade. */
export interface ShapeNeighbour {
  /** Its place along the side, as for a garage. It may go past the ends of the side. */
  startM: number
  widthM: number
  /** Away from the house. */
  depthM: number
  /** Above the inside of the ground floor. The wall between the houses is a party wall up to the roof all the same. */
  heightM: number
}
export interface Span { start: number, end: number }
/** One end of the joined house: at the corner of this one, past it, or before it, where the wall goes on outdoors. */
export type PartyEnd = 'FLUSH' | 'PAST' | 'SHORT'
/** The part of an interior face that has the joined house behind it. */
export interface PartySpan extends Span { atStart: PartyEnd, atEnd: PartyEnd }

const endOf = (past: number): PartyEnd => Math.abs(past) <= hair ? 'FLUSH' : past > 0 ? 'PAST' : 'SHORT'
/** `lengthM` is that of the exterior side, `opposed` the ends of its interior face. */
export function partySpan(neighbour: ShapeNeighbour | undefined, lengthM: number, opposed: Span): PartySpan {
  if (!neighbour) return { ...opposed, atStart: 'FLUSH', atEnd: 'FLUSH' }
  const { startM, widthM } = neighbour, endM = startM + widthM
  return { start: Math.max(opposed.start, startM), end: Math.min(opposed.end, endM), atStart: endOf(-startM), atEnd: endOf(endM - lengthM) }
}
/** The length that two stretches of one line have in common. */
export const shared = (a: Span, b: Span) => Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start))

/** What an outside corner is, from the ends that meet in it. A side that looks outdoors has none. */
export function cornerKind(before: PartyEnd | undefined, after: PartyEnd | undefined): 'OPEN' | 'PARTY' | 'RECESS' | 'NONE' {
  const closed = [before, after].filter(end => end === 'FLUSH' || end === 'PAST')
  return closed.length === 2 ? 'NONE' : closed.length === 0 ? 'OPEN' : closed[0] === 'PAST' ? 'RECESS' : 'PARTY'
}

/** The area under a gable between two places along it, above the height of the eaves. The ridge is over the middle. */
export function gableArea({ start, end }: Span, widthM: number, riseM: number): number {
  const upTo = (at: number) => at <= widthM / 2 ? riseM * at * at / widthM : riseM * widthM / 2 - riseM * (widthM - at) ** 2 / widthM
  return upTo(end) - upTo(start)
}
