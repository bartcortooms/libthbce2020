/** What a solar water heater did in an hour, a month and a year. All energies in Wh. */
import type { SolarHour } from './solar-tank-hour.js';

export interface SolarWaterHeaterPeriod {
  /** Sunlight on all the collectors, after shading. */
  sunlightWh: number;
  /** Heat of the loop into the tank. Below 0 in an hour where the pump runs and the loop cools the tank. */
  sunHeatWh: number;
  /** Heat of the electric element, which is also its electricity. */
  backupHeatWh: number;
  pumpWh: number;
  /** Heat taken out for the taps and their pipes. */
  drawnWh: number;
  tankLossWh: number;
  /** Heat above the highest temperature of the tank, which the method drops. */
  aboveMaximumWh: number;
  /** Heat in the tank at the end less that at the start. */
  storedChangeWh: number;
  pumpHours: number;
  /** Hours in which the pump stood still because the tank was at its highest temperature. */
  hoursStoppedAtMaximum: number;
  /** Hours in which the element was too small for the heat that its thermostat asked. */
  hoursElementShort: number;
}

interface SolarTankHourResult {
  readonly solar?: SolarHour;
  readonly tank: { readonly suppliedBaseHeat: number; readonly standingLossEnergy: number; readonly capRemovedEnergy: number;
    readonly storedEnergyChange: number; readonly integratedBackup?: { readonly suppliedEnergy: number; readonly remainingEnergy: number } };
  readonly service: { readonly drawDelivered: number };
}

export function solarPeriodOfHour(hour: SolarTankHourResult | undefined): SolarWaterHeaterPeriod | undefined {
  const solar = hour?.solar;
  if (hour === undefined || solar === undefined) return undefined;
  return { sunlightWh: solar.sunlightWh, sunHeatWh: solar.heatWh,
    backupHeatWh: hour.tank.integratedBackup?.suppliedEnergy ?? 0, pumpWh: solar.pumpWh, drawnWh: hour.service.drawDelivered,
    tankLossWh: hour.tank.standingLossEnergy, aboveMaximumWh: hour.tank.capRemovedEnergy, storedChangeWh: hour.tank.storedEnergyChange,
    pumpHours: solar.pumpWh > 0 ? 1 : 0, hoursStoppedAtMaximum: solar.state === 'TANK_AT_ITS_MAXIMUM' ? 1 : 0,
    hoursElementShort: (hour.tank.integratedBackup?.remainingEnergy ?? 0) > 0 ? 1 : 0 };
}

export function addSolarPeriod(period: { solarWaterHeater?: SolarWaterHeaterPeriod }, hour: SolarWaterHeaterPeriod | undefined): void {
  if (hour === undefined) return;
  const total = period.solarWaterHeater;
  if (total === undefined) { period.solarWaterHeater = { ...hour }; return; }
  for (const key of Object.keys(total) as (keyof SolarWaterHeaterPeriod)[]) total[key] += hour[key];
}
