/**
 * What the temperature of the rooms does to an air handling unit of type 4 while water evaporates in it, in the first calculation of an hour.
 *
 * @source ✅ Annexe III to the arrêté du 4 août 2021, §6.3.3.4.3.2 and §6.3.3.4.4, Eqs. 426, 427, 449, 466 and 467, pp. 366 to 374. Readings: AMB-595.
 */

/** ∆θi1 and ∆θi2 of Tableau 61 (p. 346): how far above the base temperature the flow starts to rise, and over how many kelvin it does so. */
export interface FlowByTemperature { readonly startsAfterK: number; readonly overK: number }

export interface SteeredFlowInput {
  /** The smallest and the largest flow of this hour, and the flow of the hour before, all positive and in one unit. */
  readonly least: number; readonly full: number; readonly before: number;
  /** Mean temperature of the rooms at the end of the hour before, and one hour earlier. */
  readonly roomsC: number; readonly roomsBeforeC: number;
  readonly baseC: number; readonly by: FlowByTemperature;
}

/** ✅ Eqs. 426, 427 and 449, Figure 73. The flow follows one line while the rooms get warmer and another while they cool down, and stays as it was in between. */
export function steeredFlow({ least, full, before, roomsC, roomsBeforeC, baseC, by: { startsAfterK, overK } }: SteeredFlowInput): number {
  if (roomsC <= baseC) return least;
  if (roomsC >= baseC + startsAfterK + overK) return full;
  const kept = Math.min(Math.max(before, least), full), onLineFrom = (fromC: number) => least + (full - least) * (roomsC - fromC) / overK;
  if (roomsC >= roomsBeforeC) return roomsC <= baseC + startsAfterK ? kept : Math.max(kept, onLineFrom(baseC + startsAfterK));
  return roomsC >= baseC + overK ? kept : Math.min(kept, onLineFrom(baseC));
}

/** ✅ Eqs. 466 and 467: the power of a fan at a flow between the least and the full one. With two equal flows it is that of the least. */
export function steeredPower(leastW: number, fullW: number, flow: number, least: number, full: number): number {
  const part = full === least ? 0 : (flow - least) / (full - least);
  return leastW + (fullW - leastW) * (0.6315 * part ** 3 + 0.1966 * part ** 2 + 0.1719 * part);
}
