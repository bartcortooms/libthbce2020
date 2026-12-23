// The described house as a declaration: its shape, with the constructions and the equipment of the example house.
import { describedBy, siteOf } from './own.ts'
import { fit } from './fitted.ts'
import type { House, ShapedHouse } from '../../dist/index.js'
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
    ridge: more(0.05, 0.002, 'ridge')
  } as ShapedHouse['envelope']['junctions']
}
type WindowType = ShapedHouse['envelope']['windowTypes'][string]
/** The large windows slide and the others are casements. Beside an inside corner the method wants the light of the whole product. */
function windowTypes(clear: WindowType, side: number) {
  const casement: WindowType = {
      ...structuredClone(clear),
      aouvMaxFraction: side / 100,
      openingType: 'française',
      source: clear.source + ' · Studio assumption for casement windows: maximum opening fraction = ' + side / 100
    },
    besideCorner = { tlw: 0.7, glazingPosition: 'OTHER', glazingToExteriorPlaneM: 0.1 } as const
  return {
    clear,
    casement,
    'clear-corner': { ...clear, besideCorner },
    'casement-corner': { ...casement, besideCorner }
  }
}
/** Takes the rectangular house of these settings apart, and builds the described one with it. */
export function intoShape(house: House, inputs: Inputs): ShapedHouse {
  const { answers, shape, floors } = describedBy(inputs),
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
      wall,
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
      windowTypes: windowTypes(envelope.windowTypes.clear as WindowType, inputs.side),
      junctions: junctionsOf(house)
    }
  } as unknown as ShapedHouse
}
