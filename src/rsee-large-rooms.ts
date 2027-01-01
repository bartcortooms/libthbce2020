// What a study file says of the windows beside a room of large volume, the hall of a sports building (uses 25 and 28), a large sales area of a
// shop (17) or the production hall of industry (23 and 24): which rooms each of them lights (AMB-505, AMB-665 and AMB-671).
import { isSportsUse } from './method/core/building/types.js'
import { wrongWindowLights, type WindowLights } from './method/core/lighting/window-rooms.js'
import { canHaveLargeRooms, hasLargeRoom, isLargeRoom, type RoomLightingInput } from './method/core/lighting/room-lighting.js'
import type { XmlNode } from './rsee-xml.js'
import type { ZoneContext } from './rsee.js'
import { choiceOf, optionalOf, refuse } from './rsee.js'

const isSports = (rooms: ZoneContext['rooms']) => rooms !== undefined && isSportsUse(rooms)

/** Annexe III Tableau 35 and p. 242: a window of another room (Type_volume 1) is of kind 2, and only in a large volume (0) is Type_baie read. */
export function windowLightsOf(item: XmlNode, where: string, { ledger, rooms }: Pick<ZoneContext, 'ledger' | 'rooms'>): { readonly lights?: WindowLights } {
  if (rooms === undefined || !canHaveLargeRooms(rooms)) return {}
  const wrong = (field: string, codes: string) => refuse('INVALID_FILE', where + '/' + field + ' ' + (ledger.text(item, field) ? 'is "' + ledger.text(item, field) + '"' : 'is missing') +
    '. It decides which rooms the window lights: ' + codes + ' (Annexe III Tableau 35, AMB-505).')
  const volume = choiceOf(ledger, item, 'Type_volume', [0, 1]), kind = choiceOf(ledger, item, 'Type_Baie', [0, 1, 2])
  // A group without a large room has nothing to tell apart, and `checkHallWindows` refuses one that has it.
  if (volume === undefined && !isSports(rooms) && !ledger.text(item, 'Type_volume')) return {}
  if (volume === 1) return { lights: 'OTHER_ROOMS' }
  if (volume !== 0) return wrong('Type_volume', '0 for the large room and 1 for the other rooms')
  if (kind === 0) return { lights: 'LARGE_ROOM' }
  if (kind === 1) return { lights: 'LARGE_ROOM_EVENLY' }
  return wrong('Type_Baie', 'in the large room (Type_volume 0) it is 0, or 1 for roof windows that are spread evenly')
}

interface HallWindow { readonly id: string, readonly groupId: string, readonly inclination: number, lights?: WindowLights }

/** Refuses windows that cannot light what the file says, and tells what was read of them. */
export function checkHallWindows({ rooms, envelope, mapped, approximated }: ZoneContext, groups: readonly object[]): void {
  if (rooms === undefined || !canHaveLargeRooms(rooms)) return
  const windows = envelope.windows as unknown as readonly HallWindow[]
  for (const group of groups as readonly { readonly id: string, readonly roomLighting: RoomLightingInput }[]) {
    const own = windows.filter(({ groupId }) => groupId === group.id)
    if (!isSports(rooms) && !hasLargeRoom(group.roomLighting.locals)) {
      const marked = own.filter(({ lights }) => lights !== undefined && lights !== 'OTHER_ROOMS').length
      if (marked) approximated.add('NO_LARGE_ROOM', 'Windows that the file gives to a room of large volume (Baie/Type_volume 0), in a group without a sales area of more than 300 m² or a production hall. They light its other rooms here, because only these are a large volume in a shop or in industry (Annexe III p. 482, AMB-665 and AMB-671).', marked)
      for (const window of own) delete window.lights
      continue
    }
    const wrong = wrongWindowLights(windows as never, group, rooms)
    if (wrong) {
      refuse('INVALID_FILE', 'The windows of a large room and the rooms of its group contradict each other. ' + wrong.message + ' In the file LARGE_ROOM is Baie/Type_volume 0 with Type_Baie 0, ' +
        'LARGE_ROOM_EVENLY is Type_volume 0 with Type_Baie 1, and OTHER_ROOMS is Type_volume 1 (AMB-505).')
    }
    const lit = own.filter(({ lights }) => lights !== 'OTHER_ROOMS').length
    if (own.length) mapped.add('HALL_WINDOWS', 'Which rooms each window lights, from Baie/Type_volume and Type_Baie: the large room, evenly or not, or the other rooms. They share no daylight (Annexe III Tableau 35 and Eqs. 783 and 784, AMB-501 and AMB-505).', own.length)
    if (!lit && group.roomLighting.locals.some(({ type }) => isLargeRoom(type))) {
      approximated.add('HALL_WITHOUT_DAYLIGHT', 'A sports hall, a large sales area or a production hall that no window lights, as the file says (Baie/Type_volume is 0 for none of them). Its lamps then burn in every hour with people. If it does have windows, the file marks them wrongly and Bbio is too high (AMB-505).')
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
