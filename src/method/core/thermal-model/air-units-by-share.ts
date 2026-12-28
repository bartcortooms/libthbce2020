/**
 * AMB-303: air units and electric heaters by the shares that a study gives, where some rooms have both. Annexe III §8.1.3.2 multiplies the
 * part of the floor by the part of its heat (Eq. 796) and divides by the sum of all emitters (Eqs. 798 and 799, pp. 519 and 520).
 */
import type { AirUnitHeater, AirUnitShares, AirUnitWithHeatersEmitterInput } from './air-unit-with-heaters.js';

/** Rat_s and Rat_t of one emitter: the part of the floor of the group, and the part of the heat of these rooms. */
export interface WrittenShare { readonly areaShare: number; readonly energyShare: number }
export interface AirUnitsAndHeatersByShareEmitterInput {
  readonly kind: 'NON_DUCTED_AIR_UNITS_AND_HEATERS_BY_SHARE';
  readonly groupId: string;
  readonly unit: AirUnitWithHeatersEmitterInput['unit'];
  /** Useful area of the rooms that each unit helps to heat, m². Together the part of the floor in `unitRooms`. */
  readonly servedAreasM2: readonly number[];
  readonly unitRooms: readonly WrittenShare[];
  readonly heaterRooms: readonly WrittenShare[];
  /** One sort of heater, in the rooms that it shares with a unit or has alone. */
  readonly heaters: { readonly partB: AirUnitHeater };
}

const TOLERANCE = 1e-6;
const isShare = (value: unknown): value is number => typeof value === 'number' && value > 0 && value <= 1;
const partOfFloor = (rooms: readonly WrittenShare[]) => rooms.reduce((sum, { areaShare }) => sum + areaShare, 0);
/** Eq. 796 for all rooms of one sort. */
const heatOf = (rooms: readonly WrittenShare[]) => rooms.reduce((sum, { areaShare, energyShare }) => sum + areaShare * energyShare, 0);

/** Eq. 799. The written shares need not add up to one: only what each emitter has beside the others counts. */
export function sharesAsWritten({ unitRooms, heaterRooms }: Pick<AirUnitsAndHeatersByShareEmitterInput, 'unitRooms' | 'heaterRooms'>): AirUnitShares {
  for (const [name, rooms] of [['unitRooms', unitRooms], ['heaterRooms', heaterRooms]] as const) {
    if (!Array.isArray(rooms) || rooms.length === 0 || !rooms.every(room => isShare(room?.areaShare) && isShare(room.energyShare)) || partOfFloor(rooms) > 1 + TOLERANCE) {
      throw new Error(`${name}: give each areaShare and energyShare above 0 and up to 1, with areas of at most the whole floor.`);
    }
  }
  const unit = heatOf(unitRooms), heater = heatOf(heaterRooms), all = unit + heater;
  return { reachesPartB: true, unit: unit / all, partB: heater / all, bathrooms: 0, outOfReach: 0 };
}

/** The area with a unit follows from the shares. */
export function requireAreaOfUnits({ servedAreasM2, unitRooms }: AirUnitsAndHeatersByShareEmitterInput, groupAreaM2: number): void {
  const area = servedAreasM2.reduce((sum, one) => sum + one, 0), wanted = partOfFloor(unitRooms) * groupAreaM2;
  if (!(Math.abs(area - wanted) <= TOLERANCE * groupAreaM2)) throw new Error(`servedAreasM2 add up to ${area} m², and unitRooms to ${wanted} m².`);
}
