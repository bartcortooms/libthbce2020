/**
 * Hot water of offices, teaching and other uses from electric heaters without a tank, which warm the water at the moment of use.
 * The pipes, the taps and the heaters are calculated as elsewhere. Here they only come together.
 * @source ✅ Annexe III §8.18 (electric heater, Eqs. 1065 to 1071, p. 692), §8.17.3.7.2 (several heaters, Eqs. 1017 to 1034, pp. 674 to 681) and §9.7 (pipes to the taps). Interpretation: AMB-681.
 */
import { calculateDirectJouleHour, type DirectJouleGenerator } from '../core/generation/direct-joule.js';
import type { ThermalGroup } from '../core/types.js';
import { wattHours, watts } from '../utils/units.js';
import { prepareDrawsFromBoiler } from './office-boiler.js';
import type { OfficeElectricTanks, PreparedOfficeHotWater, WaterOfUse } from './office-hot-water.js';

export interface OfficeElectricWithoutTank extends Pick<OfficeElectricTanks, 'pipes' | 'taps' | 'needAreaM2'> {
  readonly kind: 'ELECTRIC_WITHOUT_TANK';
  /** W, of all heaters together. Where they stand does not matter: they lose no heat (Eq. 1065). */
  readonly nominalPowerW: number;
}

/** `lengthM` is the length of the pipes to the taps. What the heaters cannot give in an hour is asked again in the next one (Eq. 1034). */
export function prepareElectricWithoutTank(declared: OfficeElectricWithoutTank, group: Pick<ThermalGroup, 'id' | 'area'>, lengthM: number, ofUse: WaterOfUse): PreparedOfficeHotWater {
  const owner = { generatorId: 'heaters', generationId: 'hot-water', groupId: group.id, service: 'ECS' } as const, drawsOf = prepareDrawsFromBoiler(declared, group, owner.generationId, lengthM, ofUse);
  const heaters: DirectJouleGenerator = { kind: 'DIRECT_JOULE', ...owner, nominalPower: watts(declared.nominalPowerW) };
  calculateDirectJouleHour(heaters, { ...owner, endHour: 1, requestedEnergyIncludingCarry: wattHours(0) }); // Refuses a power that the year could not calculate.
  return {
    start: () => ({ tank: undefined, recovered: { convective: watts(0), radiative: watts(0) } }),
    advance(endHour, { coldWaterTemperature }, meanAirTemperature, previous) {
      const { drew, atTapsWh, pipeLossWh, askedWh, recovered } = drawsOf(endHour, coldWaterTemperature, meanAirTemperature, previous);
      const { suppliedEnergy, consumedEnergy, remainingEnergy } = calculateDirectJouleHour(heaters, { ...owner, endHour, requestedEnergyIncludingCarry: wattHours(askedWh + (previous.owedWh ?? 0)) });
      return { atTapsWh, drawnFromTanksWh: suppliedEnergy, notServedWh: remainingEnergy, pipeLossWh, tankLossWh: 0, electricityWh: consumedEnergy, givenWh: suppliedEnergy, hotWaterTime: 0,
        next: { tank: undefined, drew, owedWh: remainingEnergy, recovered } };
    }
  };
}
