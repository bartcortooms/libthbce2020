// What a study file says of the windows of a sports hall (uses 25 and 28): which rooms each of them lights (AMB-505).
import { isSportsUse } from './method/core/building/types.js'
import { wrongWindowLights, type WindowLights } from './method/core/lighting/window-rooms.js'
import type { RoomLightingInput } from './method/core/lighting/room-lighting.js'
import type { XmlNode } from './rsee-xml.js'
import type { ZoneContext } from './rsee.js'
import { choiceOf, optionalOf, refuse } from './rsee.js'

const isSports = (rooms: ZoneContext['rooms']) => rooms !== undefined && isSportsUse(rooms)

/** Annexe III Tableau 35 and p. 242: a window of another room (Type_volume 1) is of kind 2, and only in a large volume (0) is Type_baie read. */
export function windowLightsOf(item: XmlNode, where: string, { ledger, rooms }: Pick<ZoneContext, 'ledger' | 'rooms'>): { readonly lights?: WindowLights } {
  if (!isSports(rooms)) return {}
  const wrong = (field: string, codes: string) => refuse('INVALID_FILE', where + '/' + field + ' of a sports hall ' + (ledger.text(item, field) ? 'is "' + ledger.text(item, field) + '"' : 'is missing') +
    '. It decides which rooms the window lights: ' + codes + ' (Annexe III Tableau 35, AMB-505).')
  const volume = choiceOf(ledger, item, 'Type_volume', [0, 1]), kind = choiceOf(ledger, item, 'Type_Baie', [0, 1, 2])
  if (volume === 1) return { lights: 'OTHER_ROOMS' }
  if (volume !== 0) return wrong('Type_volume', '0 for the hall and 1 for the other rooms')
  if (kind === 0) return { lights: 'LARGE_ROOM' }
  if (kind === 1) return { lights: 'LARGE_ROOM_EVENLY' }
  return wrong('Type_Baie', 'in the hall (Type_volume 0) it is 0, or 1 for roof windows that are spread evenly')
}

interface HallWindow { readonly id: string, readonly groupId: string, readonly inclination: number, readonly lights?: WindowLights }

/** Refuses windows that cannot light what the file says, and tells what was read of them. */
export function checkHallWindows({ rooms, envelope, mapped, approximated }: ZoneContext, groups: readonly object[]): void {
  if (!isSports(rooms)) return
  const windows = envelope.windows as unknown as readonly HallWindow[]
  for (const group of groups as readonly { readonly id: string, readonly roomLighting: RoomLightingInput }[]) {
    const wrong = wrongWindowLights(windows as never, group, rooms!), own = windows.filter(({ groupId }) => groupId === group.id)
    if (wrong) {
      refuse('INVALID_FILE', 'The windows of a sports hall and its rooms contradict each other. ' + wrong.message + ' In the file LARGE_ROOM is Baie/Type_volume 0 with Type_Baie 0, ' +
        'LARGE_ROOM_EVENLY is Type_volume 0 with Type_Baie 1, and OTHER_ROOMS is Type_volume 1 (AMB-505).')
    }
    const lit = own.filter(({ lights }) => lights !== 'OTHER_ROOMS').length
    if (own.length) mapped.add('HALL_WINDOWS', 'Which rooms each window of a sports hall lights, from Baie/Type_volume and Type_Baie: the hall, evenly or not, or the other rooms. They share no daylight (Annexe III Tableau 35 and Eqs. 783 and 784, AMB-501 and AMB-505).', own.length)
    if (!lit && group.roomLighting.locals.some(({ type }) => type === 'SPORTS_HALL')) {
      approximated.add('HALL_WITHOUT_DAYLIGHT', 'A sports hall that no window lights, as the file says (Baie/Type_volume is 0 for none of them). Its lamps then burn in every hour with people. If the hall does have windows, the file marks them wrongly and Bbio is too high (AMB-505).')
    }
  }
}

/** AMB-504. In a hall people need three times as much light as in circulation. A file that says the opposite numbers its rooms in another order. */
export function checkOrderOfRooms(records: readonly XmlNode[], types: readonly string[], { ledger, rooms }: Pick<ZoneContext, 'ledger' | 'rooms'>): void {
  if (!isSports(rooms)) return
  const luxOf = (type: string) => records.flatMap((record, i) => types[i] === type ? optionalOf(ledger, record, 'Eiproj') ?? [] : []).filter(lux => lux > 0)
  if (Math.min(...luxOf('CIRCULATION')) > Math.max(...luxOf('SPORTS_HALL')) && luxOf('SPORTS_HALL').length) {
    refuse('UNSUPPORTED_ELEMENT', 'The numbers of the rooms cannot be read as here: the number 0 in the lighting records is circulation and 1 the sports hall in the order of the conventional scenarios, but in this file the light of the project (Eiproj) is higher for 0 than for 1. The format does not say what its numbers mean (AMB-504).')
  }
}
