import { check } from './office.js'
import type { ResidentialAssumption } from './method/authoring/residential-evaluation-types.js'
import { UsageType } from './method/core/building/types.js'
import { LIGHT_OF_2026, type RoomLightEdition, type RoomLightingInput } from './method/core/lighting/room-lighting.js'

interface Rooms { readonly zones: readonly { readonly usage: UsageType, readonly groups: readonly { roomLighting?: RoomLightingInput }[] }[] }

/** AMB-363. The date of the permit says which edition of Tableau 78 holds for the rooms of offices. Without a date the declaration can say it itself. */
export function useLightOfPermit(building: Rooms, filing: { readonly permitDepositDate?: string } | undefined, path: string): void {
  const permitDepositDate = filing?.permitDepositDate
  if (permitDepositDate === undefined || !Array.isArray(building?.zones)) return
  const edition: RoomLightEdition = permitDepositDate < LIGHT_OF_2026 ? 'BEFORE_MAY_2026' : 'FROM_MAY_2026'
  for (const { usage, groups } of building.zones) {
    if (usage !== UsageType.OFFICE || !Array.isArray(groups)) continue
    for (const group of groups) {
      if (group.roomLighting === undefined) continue
      check(group.roomLighting.edition === undefined || group.roomLighting.edition === edition, path + '.zones[0].groups.roomLighting.edition',
        'The date of the permit asks for ' + edition + '. Leave the edition out, or give the one of that date.')
      if (edition === 'FROM_MAY_2026') group.roomLighting = { ...group.roomLighting, edition }
    }
  }
}

/** What a result says when a meeting room of offices has the 50 lux that the edition of 2026 prints. */
export const MEETING_ROOMS_AT_50_LUX = 'Meeting rooms are lit at 50 lux, as Annexe III prints since 1 May 2026 (Tableau 78). This is probably a misprint for 500 lux: ' +
  'the editions before had 500 lux here, and the meeting rooms of every other use have 300 or 500 lux. With 500 lux the lamps of these rooms have 10 W/m² in the Bbio instead of 1, so the need for light is higher.'

export function withLightOfMeetingRooms(assumptions: readonly ResidentialAssumption[], { zones }: Rooms): ResidentialAssumption[] {
  const found = zones.some(({ usage, groups }) => usage === UsageType.OFFICE && groups.some(({ roomLighting }) =>
    roomLighting?.edition === 'FROM_MAY_2026' && roomLighting.locals.some(({ type }) => type === 'MEETING_ROOM')))
  return found ? [...assumptions, { inputPath: 'building.zones[0].groups', basis: 'CALLER_ASSUMPTION', source: 'AMB-363', description: MEETING_ROOMS_AT_50_LUX }] : [...assumptions]
}
