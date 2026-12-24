// The described house as a declaration: its shape, with the constructions and the equipment of the example house.
import { describedBy, siteOf, typicalBox, typicalDoor, typicalGlazing, typicalJunctions, wallM } from './own.ts'
import { inWall, setBackM } from './own-glass.ts'
import { fit } from './fitted.ts'
import type { House, ShapedHouse, ShapeOpening } from '../../dist/index.js'
import type { SideName } from './own.ts'
import type { Inputs } from './types.ts'

const note = (text: string) => 'Atelier described house — illustrative value — ' + text
const without = <T extends object, K extends string>(value: T, ...keys: K[]) =>
  Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key as K))) as Omit<T, K>
/** The junctions with their coefficients. The sun on one: 0.6 for a medium colour × ψ × Rse 0.04 (Annexe IV, Formula 274). */
function junctions() {
  const kinds = without(typicalJunctions, 'sill')
  return Object.fromEntries(
    Object.entries(kinds).map(([kind, psiValue]) => {
      const sun = 0.6 * psiValue * 0.04
      return [kind, { psiValue, sfC: sun, sfE: sun, source: note(words[kind as keyof typeof words]) }]
    })
  ) as ShapedHouse['envelope']['junctions']
}
const words: Record<Exclude<keyof typeof typicalJunctions, 'sill'>, string> = {
  wallRoof: 'Annexe IV §5.3.1.5, row 31 A: light ceiling on masonry insulated inside',
  wallFloor: 'Annexe IV §5.3.1.1, row 6 A: slab on the ground insulated under the screed',
  outsideCorner: 'Annexe IV §5.3.1.6, row 38 A: outside corner',
  insideCorner: 'Annexe IV §5.3.1.6, row 37 A: inside corner',
  intermediateFloor: 'the most that article 22 of the order of 4 August 2021 allows for a floor between levels',
  ridge: 'ridge, without a value in Annexe IV'
}
type WindowType = ShapedHouse['envelope']['windowTypes'][string]
/**
 * A window of the catalogues in its place in the wall. The large windows slide and the others are casements. Beside an inside
 * corner the method wants the light of the whole product and the depth of the reveal.
 */
function placed(clear: WindowType, { sideId, typeId, widthM, heightM }: ShapeOpening, inputs: Inputs): WindowType {
  const { solar, light } = typicalGlazing,
    { front } = describedBy(inputs).answers,
    corner = typeId.endsWith('-corner'),
    towards = front + turns[sideId.replace('-inner', '') as SideName],
    kept = inWall({ widthM, heightM, towards, wallM, cooled: inputs.cooling, corner }),
    // One sixth of the sun that comes in is first absorbed by the window, as in the example.
    parts = (left: number) => ({ sw1: (solar * left * 5) / 6, sw2: (solar * left) / 6, sw3: 0 }),
    { bareLight } = clear as { bareLight: { tliSp: number; tlidSp: number } },
    tliSp = light * kept.light
  return {
    ...structuredClone(clear),
    ...(typeId.startsWith('casement') ? { aouvMaxFraction: inputs.side / 100, openingType: 'française' } : {}),
    assembledSolarFactors: { c: parts(kept.winter), e: parts(kept.summer) },
    bareLight: { ...bareLight, tliSp, tlidSp: (bareLight.tlidSp * tliSp) / bareLight.tliSp },
    ...(corner ? { besideCorner: { tlw: light, glazingPosition: 'OTHER', glazingToExteriorPlaneM: setBackM } } : {}),
    source:
      clear.source +
      ' · ' +
      note(
        `Sw = ${solar} and TLw = ${light}, the median of nine product lines, in a wall of ${wallM} m with the glazing ` +
          `${setBackM} m behind its face (Annexe IV, Formulas 173 to 176 and 210)`
      ) +
      (typeId.startsWith('casement')
        ? ' · Studio assumption for casement windows: maximum opening fraction = ' + inputs.side / 100
        : '')
  } as WindowType
}
const turns: Record<SideName, number> = { front: 0, left: 90, back: 180, right: 270 }
/** The shape with one type for each size and orientation of window, and these types. */
function glazed(shape: ShapedHouse['shape'], clear: WindowType, inputs: Inputs) {
  const windowTypes: Record<string, WindowType> = {},
    levels = shape.levels.map(level => ({
      ...level,
      openings: level.openings.map(opening => {
        const { sideId, typeId, widthM, heightM } = opening,
          own = [typeId, sideId.replace('-inner', ''), Math.round(widthM * 100), Math.round(heightM * 100)].join('-')
        windowTypes[own] ??= placed(clear, opening, inputs)
        return { ...opening, typeId: own }
      })
    }))
  return { shape: { ...shape, levels } as ShapedHouse['shape'], windowTypes }
}
/**
 * The entrance door, the boxes of the shutters and the sills. The shape has no place for them, so they are counted in the
 * walls, by area: the walls keep their U, and what they lose has these three in it.
 */
function withDoorBoxesAndSills(wall: House['envelope']['wall'], inputs: Inputs) {
  const { surfaces, shape } = describedBy(inputs),
    area = surfaces.walls.reduce((sum, { netM2 }) => sum + netM2, 0),
    along = shape.levels.flatMap(({ openings }) => openings).reduce((sum, { widthM }) => sum + widthM, 0),
    boxM2 = inputs.shutters ? along * typicalBox.heightM : 0,
    { uValue } = wall as { uValue: number }
  if (!area) return wall
  return {
    ...wall,
    uValue:
      uValue +
      ((typicalDoor.uValue - uValue) * typicalDoor.areaM2 +
        (typicalBox.uValue.inWall - uValue) * boxM2 +
        typicalJunctions.sill * along) /
        area,
    source:
      wall.source +
      ' · ' +
      note(
        `wall U = ${uValue} averaged with a door of ${typicalDoor.areaM2} m² (Ud = ${typicalDoor.uValue}) and ` +
          `${boxM2.toFixed(1)} m² of shutter boxes (Uc = ${typicalBox.uValue.inWall}), and ${along.toFixed(1)} m of window sills ` +
          `(ψ = ${typicalJunctions.sill}, Annexe IV §5.3.1.7, row 41 A)`
      )
  }
}
/** Takes the rectangular house of these settings apart, and builds the described one with it. */
export function intoShape(house: House, inputs: Inputs): ShapedHouse {
  const { answers, shape: described, floors } = describedBy(inputs),
    { envelope, limits } = house,
    { shape, windowTypes } = glazed(described, envelope.windowTypes.clear as WindowType, inputs),
    rest = without(structuredClone(house), 'geometry', 'envelope', 'limits'),
    { wall, slab, roof } = envelope as Extract<House['envelope'], { roof: { uValue: number } }>,
    // The shape gives the height and the low floor itself.
    maxima = without(limits!.maxima!, 'finishedAtticFloorAreaBelow1p8', 'ceilingHeight')
  fit(rest, { rooms: answers.rooms, wet: answers.wet, floors }, answers.storeys === 'slopes')
  return {
    ...rest,
    site: { ...rest.site, ...siteOf(inputs) },
    limits: { maxima },
    shape,
    envelope: {
      wall: withDoorBoxesAndSills(wall, inputs),
      // The same insulation as the example houses: R = 4.49 m²·K/W.
      slab: { ...slab, effectiveFloorResistance: 4.49 },
      ...(shape.roof.kind === 'UNHEATED_ATTIC'
        ? {
            ceiling: { uValue: roof.uValue, source: roof.source },
            attic: {
              aiuInsulation: 'INSULATED',
              aueInsulation: 'NON_INSULATED',
              uvUe: 3,
              source: note('ventilated attic under tiles')
            }
          }
        : { roof }),
      windowTypes,
      junctions: junctions()
    }
  } as unknown as ShapedHouse
}
