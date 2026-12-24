// The described house as a declaration: its shape, with the constructions and the equipment of the example house.
import { describedBy, garageOf, siteOf, typicalBox, typicalDoor, typicalGlazing } from './own.ts'
import { fit } from './fitted.ts'
import type { House, ShapedHouse } from '../../dist/index.js'
import type { Described } from './own.ts'
import type { Inputs } from './types.ts'

const note = (text: string) => 'Atelier described house — illustrative value — ' + text
const without = <T extends object, K extends string>(value: T, ...keys: K[]) =>
  Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key as K))) as Omit<T, K>
/** The coefficients of the junctions, in W/(m·K), with those of the example house for the ones it has. */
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
/** The glazing of the catalogues in the place of that of the lesson: Sw in winter and in summer, and TLw. */
function glazed(clear: WindowType): WindowType {
  const { solar, light } = typicalGlazing,
    // One sixth of the sun that comes in is first absorbed by the window, as in the example.
    parts = { sw1: (solar * 5) / 6, sw2: solar / 6, sw3: 0 },
    { bareLight } = clear as { bareLight: { tliSp: number; tlidSp: number } }
  return {
    ...clear,
    assembledSolarFactors: { c: parts, e: parts },
    bareLight: { ...bareLight, tliSp: light, tlidSp: (bareLight.tlidSp * light) / bareLight.tliSp },
    source: clear.source + ' · ' + note(`Sw = ${solar} and TLw = ${light}, the median of nine product lines`)
  } as WindowType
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
/** The large windows slide and the others are casements. Beside an inside corner the method wants the light of the whole product. */
function windowTypes(clear: WindowType, side: number) {
  const casement: WindowType = {
      ...structuredClone(clear),
      aouvMaxFraction: side / 100,
      openingType: 'française',
      source: clear.source + ' · Studio assumption for casement windows: maximum opening fraction = ' + side / 100
    },
    besideCorner = { tlw: typicalGlazing.light, glazingPosition: 'OTHER', glazingToExteriorPlaneM: 0.1 } as const
  return {
    clear,
    casement,
    'clear-corner': { ...clear, besideCorner },
    'casement-corner': { ...casement, besideCorner }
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
      source: u ? note('insulation of the lower roof, chosen by the visitor') : roof.source + ' · ' + note('assumed for the lower roof too')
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
    { answers, shape, floors } = described,
    { envelope, limits } = house,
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
      windowTypes: windowTypes(glazed(envelope.windowTypes.clear as WindowType), inputs.side),
      junctions: junctionsOf(house)
    }
  } as unknown as ShapedHouse
}
