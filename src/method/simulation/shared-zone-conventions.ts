/** What the use of a zone fixes for the groups that share its air in Bbio: their conventional ventilation and the water that people give off. */
import { UsageType, type Building, type Zone } from '../core/building/types.js';
import { requireCollectiveDwellingAreaFraction } from '../core/internal-gains/collective-scenario.js';
import { OccupancyCalculator } from '../core/internal-gains/occupancy-calculator.js';
import { ResidentialSchedule } from '../core/internal-gains/schedules.js';
import { hasRooms, useScenario } from '../core/internal-gains/use-scenarios.js';
import type { ThermalGroup } from '../core/types.js';
import { resolveAuthoredResidentialBbioVentilationFlows } from '../core/ventilation/residential-bbio-ventilation.js';
import { bbioVentilationFlowsWithRooms } from '../core/ventilation/tertiary-bbio-ventilation.js';
import type { ResidentialBbioVentilationFlows } from '../core/ventilation/types.js';
import { resolveBbioGroupReferenceSurfaces } from './bbio-needs.js';

export interface ZoneConventions {
  flowsOf(group: ThermalGroup, dayOfYear: number, hourOfDay: number): Pick<ResidentialBbioVentilationFlows, 'supply' | 'extract'>;
  /** In kg/s per m² of the group. */
  waterKgPerSPerM2(dayOfYear: number, hourOfDay: number): number;
}

/** Homes: the hygiene flow that each group declares, and the people of the mean home. */
export function homesSharingAir(zone: Zone, require: (condition: boolean, message: string) => asserts condition): ZoneConventions {
  const dwelling = zone.dwellingInfo;
  require(dwelling !== undefined && Number.isFinite(dwelling.averageDwellingArea) && dwelling.averageDwellingArea > 0 &&
    Number.isSafeInteger(dwelling.numberOfDwellings) && dwelling.numberOfDwellings > 0,
  'requires explicit dwelling area/count; no occupancy fallback is admitted.');
  if (zone.usage === UsageType.COLLECTIVE_HOUSING) requireCollectiveDwellingAreaFraction(zone);
  const density = OccupancyCalculator.calculateDensity(zone.usage, zone.area, dwelling.averageDwellingArea, dwelling.numberOfDwellings, zone.groups.length);
  return {
    flowsOf: group => resolveAuthoredResidentialBbioVentilationFlows(group.id, group.residentialBbioVentilationSystems),
    // ✅ Annexe III §2.1.1.2 / Eq40: .055kg/h at full presence; the schedule's
    // p_occ*t_occ factor already gives .7*.055=.0385kg/h during source sleep.
    // §8.3.3.1 excludes direct kitchen/WC extraction, so no process source is added.
    waterKgPerSPerM2: (day, hour) => density * new ResidentialSchedule().getSchedule(day, hour).occupancyRate * .055 / 3600
  };
}

/** AMB-470. Offices and teaching: the flows of Tableau 56-1 for the useful area of each group, and the people of the timetable of the use (Eqs. 40 and 43). */
export function roomsSharingAir(building: Building): ZoneConventions {
  const { usage } = building.zones[0];
  if (!hasRooms(usage)) throw new Error(`Usage ${String(usage)} has no rooms.`);
  const areas = resolveBbioGroupReferenceSurfaces(building);
  return {
    flowsOf: (group, day, hour) => bbioVentilationFlowsWithRooms(usage, group.id, areas.get(group.id)!.value, day, hour),
    waterKgPerSPerM2: (day, hour) => {
      const { occupantMoistureKgPerHPerM2, equipmentMoistureKgPerHPerM2 } = useScenario(usage).gains(day, hour);
      return (occupantMoistureKgPerHPerM2 + equipmentMoistureKgPerHPerM2) / 3600;
    }
  };
}
