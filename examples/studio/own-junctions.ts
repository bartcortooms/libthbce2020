// What a described house loses along its junctions. The form does not ask how they are built, so it takes details that are
// usual in a new house of masonry, insulated inside or outside, with a published coefficient for each. How they were chosen, and what
// the sources are worth: docs/studio/own-house.md, "The junctions of a described house". No study of a real house was used.
import { gablesIn } from './roof-any.ts'
import { describedBy } from './own.ts'
import { inside, lengthOf, type XY } from './plan-house.ts'
import type { ShapedHouse } from '../../dist/index.js'
import { readPsi } from './psi.ts'
import { isLight, outsideOf } from './wall-side.ts'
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
  /** Every detail of the page for masonry: 0 to 0.20. The lintel and the jambs have 0 (p. 79). */
  sill: { psi: 0.1, source: thU + 'p. 78, middle of its details' },
  lintel: { psi: 0, source: thU + 'p. 79' },
  jamb: { psi: 0, source: thU + 'p. 79' }
} as const
/** The same with the insulation on the outside of the masonry, of R 3 where the tables go by its resistance: they end there. */
export const usualOutside = {
  /** Slab insulated below, with an insulating break at its edge and near the level of the ground: 0.16 to 0.40, by how far down the insulation of the wall goes. */
  slab: { psi: 0.28, range: [0.16, 0.4], source: thU + 'p. 13, PB-TP-E4' },
  /** A floor of 16 to 20 cm, as inside: 0.06 to 0.07. The insulation passes in front of it. */
  heavyFloor: { psi: 0.07, source: thU + 'p. 48, walls insulated outside' },
  eaves: { psi: 0.05, source: thU + 'p. 60' },
  /** The masonry of the gable goes on into the attic: 0.29 to 0.31 for walls of 20 to 25 cm. */
  gable: { psi: 0.3, source: thU + 'p. 60' },
  /** 0.15 less 0.04. */
  outsideCorner: { psi: 0.11, source: thU + 'p. 71' },
  insideCorner: { psi: 0.03, source: thU + 'p. 71' },
  /** The foot of an upper wall on a heavy floor, with the insulation of the lower roof beside it. */
  roofStep: { psi: 0.03, source: thU + 'p. 65' },
  /** Every detail of the page for masonry, at R 3: 0.10 to 0.29. */
  sill: { psi: 0.2, source: thU + 'p. 80, middle of its details' },
  /** Of a window at the outer face of the masonry. */
  lintel: { psi: 0.05, source: thU + 'p. 81' },
  jamb: { psi: 0.03, source: thU + 'p. 81' }
} as const
/**
 * A wall that two houses share: one wall of masonry, 20 cm thick. The guide "Exemples de solutions acoustiques" of the ministry
 * (January 2014) shows it in three of its four solutions for terraced houses of masonry and concrete, and two leaves with a gap in
 * the other. Th-U has no coefficient for two leaves. ψ is that of the whole junction, for both houses.
 */
export const shared = {
  /** With a front of masonry of 15 to 30 cm: 0.36 to 0.41. */
  facade: { psi: 0.39, source: thU + 'p. 72' },
  /**
   * Where one of the two houses stands out: 0.36 when the insulation of the wall that goes on stops at the front that meets it,
   * 55 % for the house of that wall and 45 % for the one of that front. 0.33 when it goes on for 40 cm, 20 and 80 %. The
   * middle of both.
   */
  step: {
    psi: (0.36 * 0.55 + 0.33 * 0.2) / 2,
    source: thU + 'p. 74, middle of the two cases, the house whose wall goes on'
  },
  recess: {
    psi: (0.36 * 0.45 + 0.33 * 0.8) / 2,
    source: thU + 'p. 74, middle of the two cases, the house whose front meets it'
  },
  /** 0.05 where the wall stops under the light ceiling, 0.38 where it rises into the attic. The guide has both. */
  attic: { psi: 0.215, source: thU + 'p. 67, middle of the two cases' },
  /** The wall stops under the slopes. */
  slope: { psi: 0.05, source: thU + 'p. 67' },
  /** The wall stops under a slab that is insulated above. */
  flatRoof: { psi: 0.02, source: thU + 'p. 66' }
} as const
/** Of the shared wall only its front changes with the insulation outside. The page has no house that stands out. */
const sharedOutside = {
  facade: { psi: 0.06, source: thU + 'p. 73' },
  shift: { psi: 0.06, source: thU + 'p. 73, taken for a house that stands out too' }
} as const
/** Values of our own: no source was found for these three. */
export const ours = {
  ridge: { psi: 0.05, source: 'teaching value of our own' },
  /** The edge of a flat roof, as in the example house. */
  flatRoof: { psi: 0.18, source: 'teaching value of our own' },
  /** The same with the insulation outside, up and over a parapet. The page has one that is bare on the side of the roof. */
  flatRoofOutside: {
    psi: 0.18,
    source: 'teaching value of our own for an insulated parapet, a bare one has 0.77: ' + thU + 'p. 59'
  },
  /** Where a wall or the roof of a garage meets the wall of the house. Outside, as if the insulation went on behind it. */
  garageEdge: { psi: 0.05, source: 'teaching value of our own' },
  /** The top and the foot of the wall between open rooms and the attic, taken like a gable. */
  atticWall: { psi: 0.07, source: usual.gable.source + ', taken for the wall towards the attic too' }
} as const

/**
 * What an older house has instead, insulated inside: a floor between the levels that runs into the outer walls, and a slab with
 * nothing under it.
 */
export const old = {
  slab: { psi: 0.31, source: '3CL-DPE 2021 §3.4.1, walls insulated inside and floor without insulation' }
} as const
/** Below this resistance, in m²·K/W, a floor counts as not insulated. */
export const leastInsulation = 0.5
/**
 * Whether the edge of the upper floor is a question. A light construction has a light floor there, and insulation outside passes
 * in front of the concrete.
 */
export const hasJoint = (inputs: Inputs) =>
  !isLight(inputs) && !outsideOf(inputs) && describedBy(inputs).surfaces.bridgesM.intermediateFloor > 0

type Detail = { readonly psi: number; readonly source: string }
type Details = Record<'slab' | 'eaves' | 'gable' | 'outsideCorner' | 'insideCorner', Detail>
/** The usual details of this house, by the side of its insulation. */
const detailsOf = (inputs: Inputs): Details => (outsideOf(inputs) ? usualOutside : usual)

/** A coefficient with the sun on it: 0.6 for a medium colour × ψ × Rse 0.04 (Annexe IV, Formula 274). */
function junction({ psi, source }: { psi: number; source: string }) {
  const sun = 0.6 * psi * 0.04
  return { psiValue: psi, sfC: sun, sfE: sun, source: 'Atelier described house — ' + source }
}
/**
 * The share of the outdoor edge of a pitched roof that lies along its gables. It is read from the floor under that roof, which
 * for a drawn house can be smaller than the ground floor. The edge along a joined house has a coefficient of its own.
 */
function gableShare(inputs: Inputs) {
  const { answers, surfaces, shape } = describedBy(inputs),
    { wallRoof, ridge } = surfaces.bridgesM,
    { gableSideIds = [], rakeM = 0 } = surfaces.openSlopes ?? {},
    wallM = shape.wallThicknessM,
    open = wallRoof - (surfaces.partyBridgesM?.wallRoof ?? 0),
    top = shape.levels.at(-1)!,
    floor = { pts: (top.outline ?? shape.outline).map(({ xM, yM }): XY => [xM, yM]) },
    count = floor.pts.length,
    lengths = floor.pts.map((_, i) => lengthOf(floor, i)),
    hollow = floor.pts.findIndex((_, i) => inside(floor, i)),
    hips = shape.roof.kind === 'UNHEATED_ATTIC' && shape.roof.ends === 'HIPS',
    // Where the roof ends: at the end of each wing of an L, or by the rule for any other outline.
    wings = count === 6 ? [(hollow + count - 2) % count, (hollow + 1) % count] : gablesIn(floor.pts),
    ends = hips ? [] : wings,
    // Of a side with a joined house, only the part that looks outdoors.
    free = (i: number) => {
      const { beyond, neighbour } = (top.sides ?? shape.sides)[i],
        whole = lengths[i] - 2 * wallM
      if (beyond === 'OUTSIDE') return 1
      if (!neighbour) return 0
      const { startM, widthM } = neighbour
      return 1 - (Math.min(lengths[i] - wallM, startM + widthM) - Math.max(wallM, startM)) / whole
    },
    // Under slopes over heated rooms the edge of a gable goes up to the ridge and down.
    along = (i: number) => {
      if (answers.storeys === 'slopes') return (wallRoof - 2 * ridge) / 2
      return gableSideIds.includes((top.sides ?? shape.sides)[i].id) ? 2 * rakeM : lengths[i] - 2 * wallM
    },
    edge = (i: number) => free(i) * along(i)
  return open > 1e-9 ? ends.reduce((sum, i) => sum + edge(i), 0) / open : 0
}
const slopedEdge = (share: number, { eaves, gable }: Details) => ({
  psi: eaves.psi + (gable.psi - eaves.psi) * share,
  source: gable.source + ', eaves and gables by length'
})
const flatEdge = (inputs: Inputs) => (outsideOf(inputs) ? ours.flatRoofOutside : ours.flatRoof)
function roofEdge(inputs: Inputs) {
  const { storeys, roof } = describedBy(inputs).answers
  if (storeys !== 'slopes' && roof === 'flat') return flatEdge(inputs)
  return slopedEdge(gableShare(inputs), detailsOf(inputs))
}
/** What only a drawn house has: a lower roof beside a smaller upper floor, and a garage. */
function besideHouse(inputs: Inputs, floor: { psi: number; source: string }) {
  const { lower, shape, surfaces } = describedBy(inputs)
  return {
    ...(lower && surfaces.step
      ? {
          lowerWallRoof: junction(
            lower.kind === 'flat'
              ? flatEdge(inputs)
              : slopedEdge(
                  lower.gableM /
                    Math.max(1e-9, surfaces.step.lowerWallRoofM - (surfaces.partyBridgesM?.lowerWallRoof ?? 0)),
                  detailsOf(inputs)
                )
          ),
          // The upper wall stands on the edge of the floor between the levels, with the lower ceiling on its other side.
          roofStep: junction(
            outsideOf(inputs)
              ? usualOutside.roofStep
              : { ...floor, source: floor.source + ', taken for the foot of an upper wall too' }
          )
        }
      : {}),
    ...(shape.garage ? { garageEdge: junction(ours.garageEdge) } : {}),
    // The frame of a sunspace meets the wall as the wall of a garage does.
    ...(shape.sunspace ? { sunspaceEdge: junction(ours.garageEdge) } : {}),
    ...(surfaces.overGarage
      ? {
          garageCeilingEdge: junction({
            ...floor,
            source: floor.source + ', taken for the edges of the floor over the garage too'
          })
        }
      : {})
  }
}
/** Each house takes half (Annexe IV §5.3: ψ1 = ψ2 = 0.5 ψ). The slab has no value for this place, and keeps that of an outdoor wall. */
const half = ({ psi, source }: { psi: number; source: string }) =>
  junction({ psi: psi / 2, source: source + ', half for each house' })
function besideNeighbour(inputs: Inputs) {
  const { answers, surfaces } = describedBy(inputs),
    outside = outsideOf(inputs)
  if (!surfaces.partyBridgesM) return {}
  const { recesses, steps } = surfaces.partyBridgesM
  const top = answers.storeys === 'slopes' ? shared.slope : answers.roof === 'attic' ? shared.attic : shared.flatRoof
  return {
    partyWallCorner: half(outside ? sharedOutside.facade : shared.facade),
    partyWallRoof: half(top),
    ...(recesses ? { partyWallRecess: outside ? half(sharedOutside.shift) : junction(shared.recess) } : {}),
    ...(steps ? { partyWallStep: outside ? half(sharedOutside.shift) : junction(shared.step) } : {})
  }
}
const chosen = 'chosen by the visitor'
/** The edge of the floor between the levels: by its own question, or as the walls make it. */
function floorEdge(inputs: Inputs, given: number | undefined) {
  const { joint } = inputs,
    outside = outsideOf(inputs)
  if (outside || isLight(inputs)) {
    if (given !== undefined) return { psi: given, source: chosen }
    return outside ? usualOutside.heavyFloor : usual.lightFloor
  }
  if (joint === usual.heavyFloor.psi) return usual.heavyFloor
  return {
    psi: joint,
    source: 'chosen by the visitor (0.75 without thermal breaks, the middle of 0.72 to 0.78: Th-U 5/5, p. 47)'
  }
}
export function junctionsOf(inputs: Inputs): ShapedHouse['envelope']['junctions'] {
  const given = readPsi(inputs.psi),
    details = detailsOf(inputs),
    floor = floorEdge(inputs, given.intermediateFloor)
  const all: ShapedHouse['envelope']['junctions'] = {
    wallRoof: junction(roofEdge(inputs)),
    wallFloor: junction(inputs.slab < leastInsulation ? old.slab : details.slab),
    outsideCorner: junction(details.outsideCorner),
    insideCorner: junction(details.insideCorner),
    intermediateFloor: junction(floor),
    ridge: junction(ours.ridge),
    ...(describedBy(inputs).surfaces.openSlopes
      ? { atticWallTop: junction(ours.atticWall), atticWallFoot: junction(ours.atticWall) }
      : {}),
    ...besideHouse(inputs, floor),
    ...besideNeighbour(inputs)
  }
  // What the visitor gave takes the place of the usual detail, where this house has that junction.
  for (const [kind, psi] of Object.entries(given) as [keyof typeof all, number][])
    if (all[kind] && kind !== 'intermediateFloor') all[kind] = junction({ psi, source: chosen })
  return all
}
