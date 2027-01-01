/**
 * Which rooms a window lights, in a group with a room of large volume (AMB-501, AMB-502).
 * @source ✅ Annexe III pp. 229 and 230 (Type_baie), 277 (Eqs. 262 to 270) and 482 to 485 (§7.1.3.3 and §7.1.3.4): daylight of a room of large
 * volume does not reach the other rooms, nor the other way round.
 */
import { isSportsUse, type Building, type UsageType } from '../building/types.js';
import { getRawValue, type Degrees } from '../../utils/units.js';
import { einatFromFluxes, K_GV, K_GVU, K_VN, type LuminousFluxes } from './einat.js';
import { daylitAreaRatio, canHaveLargeRooms, hasLargeRoom, isLargeRoom, type RoomLightingInput } from './room-lighting.js';

/** Type_baie 0, 1 and 2 of Annexe III, in that order. */
export const WINDOW_LIGHTS = ['LARGE_ROOM', 'LARGE_ROOM_EVENLY', 'OTHER_ROOMS'] as const;
export type WindowLights = typeof WINDOW_LIGHTS[number];

interface LightingWindow { readonly id: string; readonly groupId: string; readonly inclination: Degrees; readonly lights?: WindowLights }

const CHOICES = 'Choose LARGE_ROOM if the window lights the large room (a sports hall, a sales area of more than 300 m², or the production hall of industry), OTHER_ROOMS if it lights any other room, such as a changing room, '
  + 'or LARGE_ROOM_EVENLY if it is one of the roof windows that are spread evenly over it.';
/** ✅ Annexe III pp. 232 and 233, the note: below 60° a surface counts as horizontal. Page 230 says 0°, but p. 492 counts the glass of saw-tooth roofs too (AMB-502). */
const inRoof = ({ inclination }: LightingWindow): boolean => getRawValue(inclination) < 60;

/** Why `lights` of this window cannot be right, in the rooms of its group. */
function problemOf(window: LightingWindow, inGroup: readonly LightingWindow[], rooms: RoomLightingInput['locals']): string | undefined {
  const { lights } = window, halls = rooms.filter(({ type }) => isLargeRoom(type));
  if (lights === undefined) return `say in \`lights\` which rooms this window lights. ${CHOICES}`;
  if (!WINDOW_LIGHTS.includes(lights)) return `\`lights\` has the unknown value ${String(lights)}. ${CHOICES}`;
  if (lights === 'OTHER_ROOMS') return halls.length < rooms.length ? undefined : 'its group has only a large room, so there are no other rooms to light. Choose LARGE_ROOM, or add the other rooms to roomLighting.';
  if (halls.length === 0) return 'its group has no room of the type SPORTS_HALL, LARGE_SALES_AREA or PRODUCTION_HALL. Choose OTHER_ROOMS, or add the large room to roomLighting.';
  if (lights === 'LARGE_ROOM') return undefined;
  if (!inRoof(window)) return 'only a roof window, with an inclination below 60°, can light a large room evenly (Annexe III pp. 230 and 232). Choose LARGE_ROOM.';
  if (inGroup.some(other => other.lights === 'LARGE_ROOM' && inRoof(other))) {
    return 'another roof window of this group is LARGE_ROOM. Either all roof windows of a large room light it evenly, or none (Annexe III p. 472). Choose the same value for all of them.';
  }
  return halls.every(({ daylightAccessRatio }) => daylightAccessRatio === 1) ? undefined
    : 'daylight reaches all of a large room that is lit evenly (Annexe III p. 482). Give that room a daylightAccessRatio of 1, or choose LARGE_ROOM.';
}

/**
 * The first window of the group whose `lights` is missing or cannot be right, with its place in the envelope. Only a use with rooms of large volume has
 * this field, and a shop or industry without one may leave it out. A hall without windows is allowed: it has no daylight (note to Eq. 784).
 */
export function wrongWindowLights(windows: readonly LightingWindow[], group: { readonly id: string; readonly roomLighting?: RoomLightingInput }, usage: UsageType): { readonly index: number; readonly message: string } | undefined {
  const inGroup = windows.filter(({ groupId }) => groupId === group.id), large = canHaveLargeRooms(usage);
  // A small shop, or the offices of industry, have nothing to tell apart.
  if (large && !isSportsUse(usage) && inGroup.every(({ lights }) => lights === undefined) && !hasLargeRoom(group.roomLighting?.locals ?? [])) return undefined;
  for (const window of inGroup) {
    const problem = large ? problemOf(window, inGroup, group.roomLighting?.locals ?? [])
      : window.lights === undefined ? undefined : `leave out \`lights\`. Only the windows of a sports hall (uses 25 and 28), of a shop (17) and of industry (23 and 24) say which rooms they light, not those of use ${String(usage)}.`;
    if (problem !== undefined) return { index: windows.indexOf(window), message: `Window '${window.id}': ${problem}` };
  }
  return undefined;
}
export function requireWindowLights({ zones, envelope: { windows } }: Pick<Building, 'zones' | 'envelope'>): void {
  for (const { usage, groups } of zones) for (const group of groups) {
    const wrong = wrongWindowLights(windows, group, usage);
    if (wrong !== undefined) throw new Error(wrong.message);
  }
}

/** The light through the windows of a group, by the rooms that they light: Flt1 to Flt3 of Eqs. 262 to 270. */
export type GroupFluxes = Record<WindowLights, LuminousFluxes>;
export const noFluxes = (): GroupFluxes => ({
  LARGE_ROOM: { fit1: 0, fit2: 0, fit3: 0 }, LARGE_ROOM_EVENLY: { fit1: 0, fit2: 0, fit3: 0 }, OTHER_ROOMS: { fit1: 0, fit2: 0, fit3: 0 }
});
export function addFluxes(sums: GroupFluxes, lights: WindowLights | undefined, { fit1, fit2, fit3 }: LuminousFluxes): void {
  const sum = sums[lights ?? 'OTHER_ROOMS'];
  sum.fit1 += fit1;
  sum.fit2 += fit2;
  sum.fit3 += fit3;
}

/** The daylight in lux on the area that it reaches: of the large rooms (Eq. 783) and of the others (Eq. 784). */
export interface GroupDaylight { readonly large: number; readonly others: number }

/** ✅ Eqs. 783 and 784. Without rooms, as in a home, daylight reaches the share `daylitRatio` of the group. A group without windows has none. */
export function groupDaylight(sums: GroupFluxes, areaM2: number, hasWindows: boolean, rooms: { readonly input: RoomLightingInput } | number): GroupDaylight {
  if (!hasWindows) return { large: 0, others: 0 };
  if (typeof rooms === 'number') return { large: 0, others: einatFromFluxes(sums.OTHER_ROOMS, areaM2 * rooms, K_VN) };
  const others = areaM2 * daylitAreaRatio(rooms.input, false), large = areaM2 * daylitAreaRatio(rooms.input, true);
  return {
    large: einatFromFluxes(sums.LARGE_ROOM_EVENLY, large, K_GVU) + einatFromFluxes(sums.LARGE_ROOM, large, K_GV),
    others: einatFromFluxes(sums.OTHER_ROOMS, others, K_VN)
  };
}
