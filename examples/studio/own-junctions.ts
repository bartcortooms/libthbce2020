// What a described house loses along its junctions. The form does not ask how they are built, so it takes details that are
// usual in a new house of masonry insulated inside, with a published coefficient for each. How they were chosen, and what
// the sources are worth: docs/studio.md, "The junctions of a described house". No study of a real house was used.
import { describedBy } from './own.ts'
import { inside, lengthOf, wallM, type XY } from './plan-house.ts'
import type { ShapedHouse } from '../../dist/index.js'
import type { Inputs } from './types.ts'

const thU = 'Règles Th-U 5/5 (2001 edition, unofficial copy), '
/** ψ in W/(m·K). Where a source gives a range for what the form does not know, the middle of it. */
export const usual = {
  /** Slab on the ground with insulation at its edge, 15 cm thick, near the level of the ground: 0.12 to 0.20. */
  slab: { psi: 0.16, source: thU + 'p. 11, PB-TP-I3' },
  /** Beams and blocks with thermal breaks, 12 + 4 to 16 + 4 cm: 0.22 to 0.30. The tables of one maker. */
  heavyFloor: { psi: 0.26, source: 'Avis Technique 3.1/16-886_V3, tables 1 and 2' },
  /** Timber floor, 20 to 30 cm: 0.13 to 0.19. */
  lightFloor: { psi: 0.16, source: thU + 'p. 48' },
  /** Light ceiling or slope, along the eaves and along a gable. */
  eaves: { psi: 0.04, source: thU + 'p. 58' },
  gable: { psi: 0.07, source: thU + 'p. 58' },
  outsideCorner: { psi: 0.02, source: thU + 'p. 70' },
  /** By the insulation of the wall: 0.14 to 0.18. */
  insideCorner: { psi: 0.16, source: thU + 'p. 70' },
  /** With 6 cm of insulation behind it; 2 to 10 cm give 0.13 to 0. The lintel and the jambs have 0 (p. 79). */
  sill: { psi: 0.04, source: thU + 'p. 78' }
} as const
/** Values of our own: no source was found for these three. */
export const ours = {
  ridge: { psi: 0.05, source: 'teaching value of our own' },
  /** The edge of a flat roof, as in the example house. */
  flatRoof: { psi: 0.18, source: 'teaching value of our own' },
  /** Where a wall or the roof of a garage meets the wall of the house, which is insulated inside. */
  garageEdge: { psi: 0.05, source: 'teaching value of our own' }
} as const

/** A coefficient with the sun on it: 0.6 for a medium colour × ψ × Rse 0.04 (Annexe IV, Formula 274). */
function junction({ psi, source }: { psi: number; source: string }) {
  const sun = 0.6 * psi * 0.04
  return { psiValue: psi, sfC: sun, sfE: sun, source: 'Atelier described house — ' + source }
}
/**
 * The share of the edge of a pitched roof that lies along its gables. It is read from the floor under that roof, which for a
 * drawn house can be smaller than the ground floor.
 */
function gableShare(inputs: Inputs) {
  const { answers, surfaces, shape } = describedBy(inputs),
    { wallRoof, ridge } = surfaces.bridgesM
  if (answers.storeys === 'slopes') return 1 - (2 * ridge) / wallRoof
  const floor = { pts: (shape.levels.at(-1)!.outline ?? shape.outline).map(({ xM, yM }): XY => [xM, yM]) },
    count = floor.pts.length,
    lengths = floor.pts.map((_, i) => lengthOf(floor, i)),
    hollow = floor.pts.findIndex((_, i) => inside(floor, i)),
    // Where the roof ends: the short sides of a rectangle, or the end of each wing of an L.
    ends =
      hollow < 0
        ? [Math.min(...lengths), Math.min(...lengths)]
        : [lengths[(hollow + count - 2) % count], lengths[(hollow + 1) % count]]
  return ends.reduce((sum, end) => sum + end - 2 * wallM, 0) / wallRoof
}
const slopedEdge = (share: number) => ({
  psi: usual.eaves.psi + (usual.gable.psi - usual.eaves.psi) * share,
  source: usual.gable.source + ', eaves and gables by length'
})
function roofEdge(inputs: Inputs) {
  const { storeys, roof } = describedBy(inputs).answers
  if (storeys !== 'slopes' && roof === 'flat') return ours.flatRoof
  return slopedEdge(gableShare(inputs))
}
/** What only a drawn house has: a lower roof beside a smaller upper floor, and a garage. */
function besideHouse(inputs: Inputs, floor: { psi: number; source: string }) {
  const { lower, shape, surfaces } = describedBy(inputs)
  return {
    ...(lower && surfaces.step
      ? {
          lowerWallRoof: junction(
            lower.kind === 'flat' ? ours.flatRoof : slopedEdge(lower.gableM / surfaces.step.lowerWallRoofM)
          ),
          // The upper wall stands on the edge of the floor between the levels, with the lower ceiling on its other side.
          roofStep: junction({ ...floor, source: floor.source + ', taken for the foot of an upper wall too' })
        }
      : {}),
    ...(shape.garage ? { garageEdge: junction(ours.garageEdge) } : {})
  }
}
export function junctionsOf(inputs: Inputs): ShapedHouse['envelope']['junctions'] {
  // A light or very light construction has a light floor between its levels.
  const floor = inputs.inertia <= 2 ? usual.lightFloor : usual.heavyFloor
  return {
    wallRoof: junction(roofEdge(inputs)),
    wallFloor: junction(usual.slab),
    outsideCorner: junction(usual.outsideCorner),
    insideCorner: junction(usual.insideCorner),
    intermediateFloor: junction(floor),
    ridge: junction(ours.ridge),
    ...besideHouse(inputs, floor)
  }
}
