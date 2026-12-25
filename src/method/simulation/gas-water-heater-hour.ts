import type { calculateInstantaneousNaturalGasWaterHeaterHour } from '../core/generation/instantaneous-natural-gas-water-heater.js';
import type { WattHours } from '../utils/units.js';

/** One hour of type 104 operation. Th-C and Th-D each keep their own history. */
export interface GasWaterHeaterHour {
  readonly ambientC: number;
  /** Operating water after the minimum-temperature correction. */
  readonly waterC: number;
  readonly runtimeFraction: number;
  readonly suppliedWh: number;
  readonly remainingWh: number;
  /** Eq. 1127 full-hour standby at this hour's temperatures, before runtime weighting. */
  readonly fullHourStandbyWh: number;
  /** Gas for the useful supply, on a lower heating value (PCI) basis. */
  readonly firingGasWh: number;
  /** Actual standby fuel, including the idle connection rule on hours without a draw. */
  readonly standbyGasWh: number;
  /** Total PCI gas. Only Th-C contributes to final energy. */
  readonly gasWh: number;
  readonly auxiliaryWh: number;
  /** Modelled thermal loss on the higher heating value (PCS) basis. */
  readonly thermalLossWh: number;
  /** Heat released to the heated volume, including auxiliary heat, before recovery. */
  readonly componentAmbientWh: number;
  /** Generation recovery entering the room this hour, produced one hour earlier. */
  readonly injectedConvectiveWh: number;
  readonly injectedRadiativeWh: number;
  /** Generation recovery booked for the next hour. Both pairs exclude pipe heat. */
  readonly nextConvectiveWh: number;
  readonly nextRadiativeWh: number;
}

export type GasWaterHeaterResult = ReturnType<typeof calculateInstantaneousNaturalGasWaterHeaterHour>;
interface Recovery {
  readonly convective: WattHours;
  readonly radiative: WattHours;
}

/** Copy the two actual recovery stocks, including any independently supplied initial stock. */
export function gasWaterHeaterHour(
  generation: GasWaterHeaterResult, injected: Recovery, next: Recovery,
): GasWaterHeaterHour {
  return {
    ambientC: generation.ambientTemperatureC,
    waterC: generation.nextState.waterTemperatureC,
    runtimeFraction: generation.runtimeRatio,
    suppliedWh: generation.suppliedEnergy,
    remainingWh: generation.remainingEnergy,
    fullHourStandbyWh: generation.currentStandbyLossEnergy,
    firingGasWh: generation.firingGasEnergy,
    standbyGasWh: generation.standbyGasEnergy,
    gasWh: generation.gasEnergy,
    auxiliaryWh: generation.auxiliaryEnergy,
    thermalLossWh: generation.thermalLossEnergy,
    componentAmbientWh: generation.componentAmbientEnergy,
    injectedConvectiveWh: injected.convective,
    injectedRadiativeWh: injected.radiative,
    nextConvectiveWh: next.convective,
    nextRadiativeWh: next.radiative,
  };
}
