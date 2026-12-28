/** REQ-066: §8.17 generation-owned operating water scalar and Eq983 admission. */
import { type Celsius, type WattHours, celsius } from '../../utils/units.js';

export type HydraulicHeatingGenerationControl =
  | { readonly kind: 'CONSTANT'; readonly constantWaterC: Celsius;
      readonly distributionMaximumC: Celsius; readonly generatorMaximumC: Celsius;
      /** AMB-287: the declaration knows that the networks ask for warmer water, against Eq. 983. Eq. 1010 then still gives the constant temperature. */
      readonly belowNetworks?: true }
  | { readonly kind: 'NETWORK_FOLLOWING'; readonly distributionMaximumC: Celsius;
      readonly generatorMaximumC: Celsius };

export interface HydraulicHeatingTemperatureInput {
  readonly generationId: string;
  readonly endHour: number;
  readonly control: HydraulicHeatingGenerationControl;
  readonly relaunch: boolean;
  readonly freshRequest: WattHours;
  readonly priorCarry: WattHours;
  readonly networkMeanC: Celsius;
  readonly previous: { readonly generationId: string; readonly endHour: number;
    readonly operatingWaterC: Celsius };
}

/** @source ✅ Annexe III §8.17.3.1 Eq983; §8.17.3.5.10.1 Eq1010. */
export function selectHydraulicHeatingTemperature(input: HydraulicHeatingTemperatureInput) {
  const control = input?.control;
  if (!input?.generationId?.trim() || !Number.isSafeInteger(input.endHour) || input.endHour < 1 ||
      input.endHour > 8760 || input.previous?.generationId !== input.generationId ||
      input.previous.endHour !== input.endHour - 1 || typeof input.relaunch !== 'boolean') {
    throw new Error('Hydraulic generation temperature requires owned contiguous predecessor and explicit relaunch.');
  }
  for (const [name, value] of Object.entries({ freshRequest: input.freshRequest, priorCarry: input.priorCarry,
    networkMeanC: input.networkMeanC, previousWaterC: input.previous.operatingWaterC,
    distributionMaximumC: control?.distributionMaximumC, generatorMaximumC: control?.generatorMaximumC })) {
    if (!Number.isFinite(value)) throw new Error(`Hydraulic generation ${name} must be explicit finite.`);
  }
  if (input.freshRequest < 0 || input.priorCarry < 0) throw new Error('Hydraulic generation requests cannot be negative.');
  let selected: Celsius;
  let source: 'CONSTANT' | 'RELAUNCH_MAXIMUM' | 'CARRY_PREDECESSOR' | 'NETWORK_MEAN';
  if (control?.kind === 'CONSTANT') {
    if (!Number.isFinite(control.constantWaterC) || control.generatorMaximumC < control.constantWaterC ||
        (control.distributionMaximumC > control.constantWaterC && control.belowNetworks !== true)) {
      throw new Error('Eq983 constant generation requires generator maximum ≥ constant ≥ distribution maximum.');
    }
    selected = control.constantWaterC; source = 'CONSTANT';
  } else if (control?.kind === 'NETWORK_FOLLOWING') {
    if (control.generatorMaximumC < control.distributionMaximumC) {
      throw new Error('Eq983 network-following generation requires generator maximum ≥ distribution maximum.');
    }
    if (input.relaunch) { selected = control.distributionMaximumC; source = 'RELAUNCH_MAXIMUM'; }
    else if (input.freshRequest === 0 && input.priorCarry > 0) {
      selected = input.previous.operatingWaterC; source = 'CARRY_PREDECESSOR';
    } else { selected = input.networkMeanC; source = 'NETWORK_MEAN'; }
  } else throw new Error('Hydraulic generation management must be explicit constant or network-following.');
  return { generationId: input.generationId, endHour: input.endHour,
    operatingWaterC: celsius(selected), source,
    next: { generationId: input.generationId, endHour: input.endHour, operatingWaterC: celsius(selected) } };
}
