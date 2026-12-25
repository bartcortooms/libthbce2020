// A bathroom with a fan of its own in the wall, beside the extraction of the other wet rooms: usual where a duct cannot
// reach that room any more, as in a house that is renovated.
import type { Declared, Inputs } from './types.ts'

const note = (text: string) => 'Atelier — illustrative value — ' + text
/** A small fan with a humidity switch, in m³/h and W. The method has no default. The values of the library's guide. */
export const wallFan = { baseM3PerHour: 15, peakM3PerHour: 30, baseW: 2, peakW: 5 }

interface Fixed {
  kind: string
  basis: string
  productReference: string
  inlets: object
  extract: { baseFlowM3PerHour: number; ducts: object }
  fans: { baseW: number; peakW: number }
  wetRoomInventory: {
    numberOfBathroomsWithWc: number
    numberOfBathroomsWithoutWc: number
    numberOfOtherWetRooms: number
    numberOfSeparateWcs: number
  }
}
/** The wet rooms, one entry each, the bathroom of the fan last: one without a WC if there is one. */
function wetRoomsOf(rooms: Fixed['wetRoomInventory']) {
  const several = (count: number, name: string) => Array.from({ length: count }, () => name)
  return [
    'KITCHEN',
    ...several(rooms.numberOfOtherWetRooms, 'OTHER_WET_ROOM'),
    ...several(rooms.numberOfSeparateWcs, 'SEPARATE_WC'),
    ...several(rooms.numberOfBathroomsWithWc, 'BATHROOM_WITH_WC'),
    ...several(rooms.numberOfBathroomsWithoutWc, 'BATHROOM_WITHOUT_WC')
  ]
}
/** Whether this house can have one: the visitor describes its bathrooms. */
export const canHaveWallFan = ({ example }: Inputs) => example === 'mine'
/** The house with that fan, for the library. The normal flows add up to those of one system, and its fan is smaller. */
export function withWallFan(house: Declared, inputs: Inputs): Declared {
  if (inputs.vent !== 'fixed-apart' || !canHaveWallFan(inputs)) return house
  const { ventilation } = house as unknown as { ventilation: Fixed },
    { basis, wetRoomInventory, inlets, extract, fans, productReference } = ventilation,
    rooms = wetRoomsOf(wetRoomInventory),
    { baseM3PerHour, peakM3PerHour, baseW, peakW } = wallFan,
    left = extract.baseFlowM3PerHour - baseM3PerHour,
    share = left / extract.baseFlowM3PerHour
  return {
    ...house,
    ventilation: {
      kind: 'SEVERAL_SINGLE_FLOW',
      basis,
      wetRoomInventory,
      inlets,
      systems: [
        {
          id: 'ducted',
          kind: 'FIXED_SINGLE_FLOW',
          serves: rooms.slice(0, -1),
          productReference,
          extract: { ...extract, baseFlowM3PerHour: left, peakFlowM3PerHour: left },
          fans: { ...fans, baseW: fans.baseW * share, peakW: fans.peakW * share }
        },
        {
          id: 'bathroom',
          kind: 'FIXED_SINGLE_FLOW',
          serves: rooms.slice(-1),
          productReference: note('fan in the wall of a bathroom, with a humidity switch'),
          extract: {
            ...extract,
            baseFlowM3PerHour: baseM3PerHour,
            peakFlowM3PerHour: peakM3PerHour,
            // The fan stands in the wall: there is no duct that could leak.
            ducts: { ...extract.ducts, area: 0 },
            flowReference: note('flows of one bathroom')
          },
          fans: {
            baseW,
            peakW,
            peakHoursPerWeek: {
              kind: 'SOURCE_TABLE58_FIXED_SF_PEAK_DURATION',
              control: 'HUMIDITY_SWITCH',
              operation: 'INDEPENDENT',
              scope: 'SINGLE_ACTUAL_EXTRACTION_MOUTH',
              source: note('fan with a humidity switch')
            },
            reference: note('small fan at two speeds')
          }
        }
      ]
    }
  } as unknown as Declared
}
