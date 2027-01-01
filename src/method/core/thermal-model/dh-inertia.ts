/** REQ-047: explicit Th-D inertia; no annual history or initialization producer. */
import { resolveGroupDailyInertia, type GroupDailyInertiaDeclaration } from '../building/thermal-inertia.js';
import { THERMAL_CONSTANTS } from '../../utils/constants.js';
import {
  type Area, type ThermalCapacityPerArea, type JoulesPerKelvin, type WattsPerKelvin,
  type Kelvin, type Watts, joulesPerKelvin, wattsPerKelvin, watts, kelvin,
  kelvinToCelsius, getRawValue,
} from '../../utils/units.js';

/** Table 54: the custom capacity is active only for selector 0. */
export type DhSequentialCapacity =
  | { readonly type: 0; readonly capacityPerArea: ThermalCapacityPerArea }
  | { readonly type: 1 | 2 | 3 | 4 | 5; readonly capacityPerArea?: never };
/** Eq. 316: an explicitly selected annual type 1 copies sequential capacity. */
export type DhAnnualCapacity =
  | { readonly type: 0; readonly capacityPerArea: ThermalCapacityPerArea }
  | { readonly type: 1; readonly capacityPerArea?: never };

export interface DhGroupInertiaInput {
  readonly area: Area;
  readonly daily: Omit<GroupDailyInertiaDeclaration, 'id'>;
  readonly sequential: DhSequentialCapacity;
  readonly annual: DhAnnualCapacity;
  /** Ams_surf, required in every §5.21.3.3 branch; dimensionless. */
  readonly sequentialExchangeAreaRatio: number;
  /** Ama_surf, required in every §5.21.3.3 branch; dimensionless. */
  readonly annualExchangeAreaRatio: number;
}

export interface DhAdditionalInertiaParameters {
  readonly capacityDifference: JoulesPerKelvin;
  readonly conductanceDifference: WattsPerKelvin;
}

export interface DhResolvedGroupInertia {
  readonly dailyCapacityPerArea: ThermalCapacityPerArea;
  readonly dailyCapacity: JoulesPerKelvin;
  readonly Hgis: WattsPerKelvin;
  readonly Hgmqs: WattsPerKelvin;
  readonly sequential: DhAdditionalInertiaParameters;
  readonly annual: DhAdditionalInertiaParameters;
}

/** Genuine previous endpoint/history mean; not an inferred annual initializer. */
export type DhAdditionalInertiaStepInput =
  | { readonly kind: 'INACTIVE'; readonly previousTemperature?: never; readonly historyMean?: never }
  | { readonly kind: 'ACTIVE'; readonly previousTemperature: Kelvin; readonly historyMean: Kelvin };

export type DhAdditionalInertiaStepResult =
  | { readonly kind: 'INACTIVE'; readonly heatFlow: Watts }
  | { readonly kind: 'ACTIVE'; readonly finalTemperature: Kelvin;
      readonly meanTemperature: Kelvin; readonly heatFlow: Watts };

function nonnegative(value: number, name: string): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`DH inertia ${name} must be finite and nonnegative; received ${String(value)}.`);
  }
  return value;
}

/** Check the physical temperature range for an input in kelvin. */
export function requireDhTemperature(value: Kelvin, name: string): Kelvin {
  if (!Number.isFinite(value)) throw new Error(`DH ${name} must be finite Kelvin.`);
  kelvinToCelsius(value);
  return value;
}

/** @source ✅ Annexe III §5.21.3.3, Table 54 and Eq. 316. */
function capacityDensity(
  input: DhSequentialCapacity | DhAnnualCapacity,
  preceding: number,
  kind: 'sequential' | 'annual'
): number {
  if (input === undefined || input === null) throw new Error(`DH requires an explicit ${kind} inertia selector.`);
  if (input.type === 0) return nonnegative(input.capacityPerArea, `${kind} custom capacity`);
  if (input.capacityPerArea !== undefined) {
    throw new Error(`DH ${kind} custom capacity is only active for type 0.`);
  }
  if (input.type === 1 || (kind === 'sequential' && input.type === 2)) return preceding;
  if (kind === 'sequential') {
    switch (input.type) {
      case 3: return 260; // AMB-099: Table 54 prints 250, the Th-Bat rules in force 260 (Tables 89 and 110).
      case 4: return 500;
      case 5: return 850;
    }
  }
  throw new Error(`DH invalid ${kind} inertia selector ${String(input.type)}.`);
}

/** @source ✅ Annexe III §5.21.3.3–.4, Tables 52–54 and Eqs. 316–332. */
export function resolveDhGroupInertia(input: DhGroupInertiaInput): DhResolvedGroupInertia {
  const area = nonnegative(input.area, 'group area');
  if (area === 0) throw new Error('DH group area must be positive for the RC solver.');
  if (input.daily === undefined || input.daily === null) throw new Error('DH daily inertia declaration is required.');
  if (!Number.isInteger(input.daily.inertiaClass) || input.daily.inertiaClass < 0 || input.daily.inertiaClass > 5) {
    throw new Error('DH daily inertia selector must be an integer in 0..5.');
  }
  const daily = resolveGroupDailyInertia({ ...input.daily, id: 'DH group' });
  const cms = capacityDensity(input.sequential, daily.cmqSurf, 'sequential');
  const cma = capacityDensity(input.annual, cms, 'annual');
  const ams = nonnegative(input.sequentialExchangeAreaRatio, 'Ams_surf');
  const ama = nonnegative(input.annualExchangeAreaRatio, 'Ama_surf');
  // AMB-634: a daily class very heavy (370) stores more than a two-week class light (260). By p. 314 the extra capacity is then zero, not negative.
  const moreInTwoWeeks = Math.max(0, cms - daily.cmqSurf), moreInTheYear = Math.max(0, cma - cms);
  // Eq. 332: without capacity of its own the annual node stores nothing, so an exchange area of zero, which Table 52 allows, has no effect.
  const inactiveAnnual = ama === 0 && moreInTheYear === 0;
  // Eq. 331: so does the two-week node of the classes 1 and 2 of Table 54, which have the daily capacity (AMB-336).
  const inactiveSequential = ams === 0 && moreInTwoWeeks === 0, nothing = { capacityDifference: joulesPerKelvin(0), conductanceDifference: wattsPerKelvin(0) };
  if (daily.amqSurf === 0 || (ams === 0 && !inactiveSequential) || (ama === 0 && !inactiveAnnual)) {
    throw new Error('Unsupported DH zero exchange-area resistance representation (Table 52 allows zero).');
  }
  if (daily.cmqSurf === 0) throw new Error('The DH RC solver requires positive daily capacity.');
  const his = THERMAL_CONSTANTS.his;
  const dailyResistance = 1 / (his * daily.amqSurf * area);
  const additional = (kind: 'sequential' | 'annual', ratio: number, difference: number): DhAdditionalInertiaParameters => {
    nonnegative(difference, 'capacity-density difference');
    const capacityDifference = nonnegative(difference * area * 1000, 'capacity difference (J/K)');
    if (difference !== 0 && capacityDifference === 0) {
      throw new Error('Unsupported underflow of a nonzero DH capacity difference.');
    }
    const exchangeConductance = his * ratio * area;
    const resistance = 1 / exchangeConductance;
    if (!Number.isFinite(exchangeConductance) || exchangeConductance === 0 ||
        !Number.isFinite(resistance) || resistance === 0) {
      throw new Error('Unsupported non-finite DH extra exchange conductance/resistance.');
    }
    const resistanceDifference = resistance - dailyResistance;
    if (resistanceDifference === 0 && ratio !== daily.amqSurf) {
      throw new Error('Unsupported indistinguishable DH resistances for unequal authored exchange areas.');
    }
    // Eqs. 329/330 explicitly prescribe zero conductance for equal resistances.
    // AMB-099: below zero, heat would flow from cold to warm. Without extra capacity nothing is stored, so the area has no effect.
    if (resistanceDifference < 0 && capacityDifference > 0) {
      throw new Error(`The ${kind === 'sequential' ? 'two-week' : 'annual'} heat storage of this group has a larger exchange area (${ratio} m²/m²) ` +
        `than the daily one (${daily.amqSurf} m²/m²). Annexe III Eqs. 329 and 330 have no meaning then. Choose another inertia class or exchange area.`);
    }
    const conductanceDifference = resistanceDifference <= 0 ? 0 : 1 / resistanceDifference;
    if (!Number.isFinite(conductanceDifference)) throw new Error('Unsupported non-finite DH inertia conductance.');
    return { capacityDifference: joulesPerKelvin(capacityDifference),
      conductanceDifference: wattsPerKelvin(conductanceDifference) };
  };
  const dailyCapacity = nonnegative(daily.cmqSurf * area * 1000, 'daily capacity (J/K)');
  const Hgis = 4.5 * area / (1 / THERMAL_CONSTANTS.hci - 1 / his);
  const Hgmqs = his * daily.amqSurf * area;
  if (!Number.isFinite(Hgis) || !Number.isFinite(Hgmqs) || !Number.isFinite(dailyResistance)) {
    throw new Error('Unsupported non-finite DH internal conductance/resistance.');
  }
  return {
    dailyCapacityPerArea: daily.cmqSurf as ThermalCapacityPerArea,
    dailyCapacity: joulesPerKelvin(dailyCapacity),
    Hgis: wattsPerKelvin(Hgis), Hgmqs: wattsPerKelvin(Hgmqs),
    sequential: inactiveSequential ? nothing : additional('sequential', ams, moreInTwoWeeks), annual: inactiveAnnual ? nothing : additional('annual', ama, moreInTheYear),
  };
}

/**
 * REQ-047: one hourly Eqs. 354–360 recurrence from genuine explicit operands.
 * @source ✅ Annexe III §5.21.3.10 Eqs. 354–360; §5.21.3.4 Eqs. 329–332.
 * No Eq. 353/357 indexing, initialization, clipping or inactive endpoint.
 */
export function calculateDhAdditionalInertiaStep(
  parameters: DhAdditionalInertiaParameters,
  input: DhAdditionalInertiaStepInput
): DhAdditionalInertiaStepResult {
  const capacity = nonnegative(parameters.capacityDifference, 'capacity difference');
  const conductance = getRawValue(parameters.conductanceDifference);
  if (!Number.isFinite(conductance)) throw new Error('DH inertia conductance must be finite.');
  if (input === undefined || input === null) throw new Error('DH extra inertia state declaration is required.');
  if (capacity === 0 && conductance === 0) {
    if (input.kind !== 'INACTIVE' || input.previousTemperature !== undefined || input.historyMean !== undefined) {
      throw new Error('DH zero capacity/conductance requires explicit INACTIVE state without temperatures.');
    }
    return { kind: 'INACTIVE', heatFlow: watts(0) };
  }
  if (input.kind !== 'ACTIVE') throw new Error('DH nonzero extra inertia requires genuine ACTIVE prior state/history mean.');
  const previous = requireDhTemperature(input.previousTemperature, 'previous extra-inertia temperature');
  const history = requireDhTemperature(input.historyMean, 'extra-inertia history mean');
  const rate = capacity / 3600; // J/K per one hour; source kJ/K / 3.6.
  const denominator = rate + 0.5 * conductance;
  if (!Number.isFinite(denominator) || denominator === 0) {
    throw new Error('Unsupported singular DH extra-inertia recurrence denominator.');
  }
  // Algebraically identical centered recurrence in temperature differences;
  // avoids cancellation of the Kelvin offset. Signed conductance is retained.
  const change = conductance * (history - previous) / denominator;
  const finalTemperature = requireDhTemperature(kelvin(previous + change), 'extra-inertia endpoint');
  const meanTemperature = requireDhTemperature(kelvin(previous + change / 2), 'extra-inertia mean');
  const heatFlow = conductance * (meanTemperature - history);
  if (!Number.isFinite(heatFlow)) throw new Error('DH extra-inertia heat flow must be finite.');
  return { kind: 'ACTIVE', finalTemperature, meanTemperature, heatFlow: watts(heatFlow) };
}
