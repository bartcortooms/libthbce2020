// The described house as a declaration: its shape, with the constructions and the equipment of the example house.
import { describedBy, garageOf, siteOf, typicalBox, typicalDoor, typicalGlazing } from './own.ts'
import { inWall, setBackM } from './own-glass.ts'
import { wallM } from './plan-house.ts'
import { fit } from './fitted.ts'
import type { House, ShapedHouse, ShapeOpening } from '../../dist/index.js'
import type { Described, SideName } from './own.ts'
import type { Inputs } from './types.ts'

const note = (text: string) => 'Atelier described house — illustrative value — ' + text
const without = <T extends object, K extends string>(value: T, ...keys: K[]) =>
  Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key as K))) as Omit<T, K>
/** The coefficients of the junctions, in W/(m·K): teaching values of our own, those of the example house where it has them. */
function junctionsOf(house: House) {
  const [wallRoof, wallFloor, outsideCorner] = house.envelope.bridges.map(junction => without(junction, 'lengthM'))
  const more = (psiValue: number, sf: number, text: string) => ({ psiValue, sfC: sf, sfE: sf, source: note(text) })
  return {
    wallRoof,
    wallFloor,
    outsideCorner,
    insideCorner: more(0.1, 0.004, 'inside corner'),
    intermediateFloor: more(0.2, 0.008, 'edge of the floor between the levels'),
    ridge: more(0.05, 0.002, 'ridge'),
    lowerWallRoof: wallRoof,
    roofStep: more(0.2, 0.008, 'foot of an upper wall on the ceiling below'),
    garageEdge: more(0.05, 0.002, 'edge of the garage on the wall')
  } as ShapedHouse['envelope']['junctions']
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
    towards = front + turns[sideId.split('-')[0] as SideName],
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
          own = [typeId, sideId.split('-')[0], Math.round(widthM * 100), Math.round(heightM * 100)].join('-')
        windowTypes[own] ??= placed(clear, opening, inputs)
        return { ...opening, typeId: own }
      })
    }))
  return { shape: { ...shape, levels } as ShapedHouse['shape'], windowTypes }
}
/**
 * The entrance door and the boxes of the shutters. The shape has no place for them, so they are counted in the walls,
 * by area: the walls keep their U, and what they lose has these two in it.
 */
function withDoorAndBoxes(wall: House['envelope']['wall'], inputs: Inputs) {
  const { surfaces, shape, doorM2 } = describedBy(inputs),
    area = surfaces.walls.reduce((sum, { netM2 }) => sum + netM2, 0),
    along = shape.levels.flatMap(({ openings }) => openings).reduce((sum, { widthM }) => sum + widthM, 0),
    boxM2 = inputs.shutters ? along * typicalBox.heightM : 0,
    { uValue } = wall as { uValue: number }
  if (!area) return wall
  return {
    ...wall,
    uValue: uValue + ((typicalDoor.uValue - uValue) * doorM2 + (typicalBox.uValue.inWall - uValue) * boxM2) / area,
    source:
      wall.source +
      ' · ' +
      note(
        `wall U = ${uValue} averaged with a door of ${Number(doorM2.toFixed(2))} m² (Ud = ${typicalDoor.uValue}) and ` +
          `${boxM2.toFixed(1)} m² of shutter boxes (Uc = ${typicalBox.uValue.inWall})`
      )
  }
}
type Roof = Extract<House['envelope'], { roof: { uValue: number } }>['roof']
/** The roof beside a smaller upper floor and the garage: what the plan says of them, and what is assumed. */
function besideHouse({ plan, shape, answers }: Described, roof: Roof) {
  const { lowerRoof, garage } = shape,
    u = plan?.lower?.u,
    covered = {
      ...roof,
      uValue: u ?? roof.uValue,
      source: u
        ? note('insulation of the lower roof, chosen by the visitor')
        : roof.source + ' · ' + note('assumed for the lower roof too')
    }
  return {
    ...(lowerRoof?.kind === 'FLAT' ? { lowerRoof: covered } : {}),
    ...(lowerRoof?.kind === 'UNHEATED_ATTIC'
      ? { lowerCeiling: { uValue: covered.uValue, source: covered.source }, lowerAttic: ventilated }
      : {}),
    ...(garage && plan
      ? {
          garage: {
            aueInsulation: garageOf(answers, plan).insulated ? 'INSULATED' : 'NON_INSULATED',
            // Table 6 of Annexe IV §1.5.2, garage of a house.
            uvUe: 3,
            source: note('unheated garage')
          }
        }
      : {})
  }
}
const ventilated = {
  aiuInsulation: 'INSULATED',
  aueInsulation: 'NON_INSULATED',
  uvUe: 3,
  source: note('ventilated attic under tiles')
}
/** Takes the rectangular house of these settings apart, and builds the described one with it. */
export function intoShape(house: House, inputs: Inputs): ShapedHouse {
  const described = describedBy(inputs),
    { answers, floors } = described,
    { envelope, limits } = house,
    { shape, windowTypes } = glazed(described.shape, envelope.windowTypes.clear as WindowType, inputs),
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
      wall: withDoorAndBoxes(wall, inputs),
      // The same insulation as the example houses: R = 4.49 m²·K/W.
      slab: { ...slab, effectiveFloorResistance: 4.49 },
      ...(shape.roof.kind === 'UNHEATED_ATTIC'
        ? {
            ceiling: { uValue: roof.uValue, source: roof.source },
            attic: ventilated
          }
        : { roof }),
      ...besideHouse(described, roof),
      windowTypes,
      junctions: junctionsOf(house)
    }
  } as unknown as ShapedHouse
}
