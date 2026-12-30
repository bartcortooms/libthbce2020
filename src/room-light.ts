import { check } from './office.js'
import type { ResidentialAssumption } from './method/authoring/residential-evaluation-types.js'
import { UsageType } from './method/core/building/types.js'
import { USES_WITH_LIGHT_BY_EDITION, type RoomLightingInput } from './method/core/lighting/room-lighting.js'
import { annexEditionOf } from './method/core/regulatory/annex-edition.js'
import { usesBbioRule, type BbioComparisonProfile } from './method/simulation/bbio-comparison.js'

interface Rooms { readonly zones: readonly { readonly usage: UsageType, readonly groups: readonly { roomLighting?: RoomLightingInput }[] }[] }

/** AMB-363 and AMB-491. The date of the permit says which edition of Tableau 78 holds for the rooms of offices and of primary schools. Without a date the declaration can say it itself. */
export function useLightOfPermit(building: Rooms, filing: { readonly permitDepositDate?: string } | undefined, path: string): void {
  const permitDepositDate = filing?.permitDepositDate
  if (permitDepositDate === undefined || !Array.isArray(building?.zones)) return
  const edition = annexEditionOf(permitDepositDate)
  for (const { usage, groups } of building.zones) {
    if (!USES_WITH_LIGHT_BY_EDITION.has(usage) || !Array.isArray(groups)) continue
    for (const group of groups) {
      if (group.roomLighting === undefined) continue
      check(group.roomLighting.edition === undefined || group.roomLighting.edition === edition, path + '.zones[0].groups.roomLighting.edition',
        'The date of the permit asks for ' + edition + '. Leave the edition out, or give the one of that date.')
      // Without an edition offices have the numbers of before, and schools those of 2026.
      if ((edition === 'FROM_MAY_2026') === (usage === UsageType.OFFICE)) group.roomLighting = { ...group.roomLighting, edition }
    }
  }
}

/** What a result says when a meeting room of offices has the 50 lux that the edition of 2026 prints. */
export const MEETING_ROOMS_AT_50_LUX = 'Meeting rooms are lit at 50 lux, as Annexe III prints since 1 May 2026 (Tableau 78). This is probably a misprint for 500 lux: ' +
  'the editions before had 500 lux here, and the meeting rooms of every other use have 300 or 500 lux. With 500 lux the lamps of these rooms have 10 W/m² in the Bbio instead of 1, so the need for light is higher. ' +
  'The rules closest to official results keep 500 lux.'
/** The same under the rule MEETING_ROOM_AT_500_LUX. */
const MEETING_ROOMS_KEPT_AT_500_LUX = 'The Bbio lights meeting rooms at 500 lux, by our rule MEETING_ROOM_AT_500_LUX. Annexe III prints 50 lux since 1 May 2026 (Tableau 78), which is probably a misprint. ' +
  'No study with a permit from that day has shown yet which of the two official results follow. The DH has 500 lux only with the same rule, and the Cep has the 50 lux of the text.'

export function withLightOfMeetingRooms(assumptions: readonly ResidentialAssumption[], { zones }: Rooms, profile: BbioComparisonProfile | undefined): ResidentialAssumption[] {
  const found = zones.some(({ usage, groups }) => usage === UsageType.OFFICE && groups.some(({ roomLighting }) =>
    roomLighting?.edition === 'FROM_MAY_2026' && roomLighting.locals.some(({ type }) => type === 'MEETING_ROOM')))
  return found ? [...assumptions, { inputPath: 'building.zones[0].groups', basis: 'CALLER_ASSUMPTION', source: 'AMB-363', description: usesBbioRule(profile, 'MEETING_ROOM_AT_500_LUX') ? MEETING_ROOMS_KEPT_AT_500_LUX : MEETING_ROOMS_AT_50_LUX }] : [...assumptions]
}
