/** REQ-050: actual installation and effective Th-D cooling are distinct. */
import type { Zone } from '../core/building/types.js';
import { watts } from '../utils/units.js';
import { prepareAirToAirCooling, type AirToAirCoolingGenerator } from '../core/generation/air-to-air-cooling.js';

/**
 * Independent cooling-only service. Dependencies name services outside the
 * disabled cooling subsystem, including operation when cooling is off.
 * Cooling's own internal air movement/dehumidification is disabled with it.
 * No capacity/COP is needed for a service which never operates in Th-D.
 */
export interface DhInstalledCoolingOnlyService {
  readonly kind: 'INDEPENDENT_COOLING_ONLY';
  readonly systemId: string;
  readonly zoneId: string;
  readonly groupId: string;
  readonly dependencies: {
    readonly heating: 'NONE';
    readonly ventilation: 'NONE';
    readonly recirculation: 'NONE';
    /** AMB-064: disabled with the cooling it belongs to (§13.5.3.1). */
    readonly dehumidification: 'NONE';
    readonly recoveredHeat: 'NONE';
  };
}

/** REQ-089: complete actual mono-service product echoed, never operated in Th-D (§13.5.3.1). */
export interface DhInstalledDeclaredCoolingOnlyService extends DhInstalledCoolingOnlyService {
  readonly generator: AirToAirCoolingGenerator;
}

/** REQ-074: actual cooling function of the same declared shared air/water HP.
 * Th-D disables cooling, but its heating/ECS machine and physical identities remain.
 */
export interface DhInstalledReversibleSharedHpCooling {
  readonly kind: 'REVERSIBLE_SHARED_AIR_WATER_HP_COOLING';
  readonly systemId: string;
  readonly zoneId: string;
  readonly groupId: string;
  readonly generatorId: string;
  readonly generationId: string;
  readonly storageAssemblyId: string;
  readonly dependencies: {
    readonly heating: 'SAME_SHARED_HEAT_PUMP';
    readonly ventilation: 'NONE';
    readonly recirculation: 'NONE';
    /** AMB-064: disabled with the cooling it belongs to (§13.5.3.1). */
    readonly dehumidification: 'NONE';
    readonly recoveredHeat: 'NONE';
  };
}

/**
 * REQ-090: actual cooling mode of the same declared reversible non-ducted air/air split
 * (Sys_Thermo_Rev = 2, Tableau 146). Th-D disables the cooling (§13.5.3.1); the machine's
 * air emitter still heats, and its generator is echoed, not executed (REQ-048).
 */
export interface DhInstalledReversibleAirToAirHpCooling {
  readonly kind: 'REVERSIBLE_AIR_TO_AIR_HP_COOLING';
  readonly systemId: string;
  readonly zoneId: string;
  readonly groupId: string;
  readonly generatorId: string;
  readonly generationId: string;
  readonly dependencies: {
    readonly heating: 'SAME_AIR_TO_AIR_HEAT_PUMP';
    readonly ventilation: 'NONE';
    readonly recirculation: 'NONE';
    /** AMB-064: disabled with the cooling it belongs to (§13.5.3.1). */
    readonly dehumidification: 'NONE';
    readonly recoveredHeat: 'NONE';
  };
}

/** AMB-351: a heat pump on water that heats and cools the floors. Th-D disables the cooling (§13.5.3.1). */
export interface DhInstalledReversibleAirWaterHpCooling {
  readonly kind: 'REVERSIBLE_AIR_WATER_HP_COOLING';
  readonly systemId: string;
  readonly zoneId: string;
  readonly groupId: string;
  readonly generatorId: string;
  readonly generationId: string;
  readonly dependencies: {
    readonly heating: 'SAME_AIR_WATER_HEAT_PUMP';
    readonly ventilation: 'NONE';
    readonly recirculation: 'NONE';
    readonly dehumidification: 'NONE';
    readonly recoveredHeat: 'NONE';
  };
}

export type DhInstalledCoolingService = DhInstalledReversibleAirWaterHpCooling | DhInstalledCoolingOnlyService | DhInstalledDeclaredCoolingOnlyService | DhInstalledReversibleSharedHpCooling |
  DhInstalledReversibleAirToAirHpCooling;

/**
 * @source ✅ Annexe III §13.5.1/.3.1: retain actual inputs, change
 * Is_climatise to0 and disable AC; §4.6.3.2: no cooling authorization.
 * Independence or an owned shared-heating link is a bounded implementation
 * contract, not a regulatory AC ban.
 */
export function prepareDhCoolingContext(
  zone: Zone, groupId: string, installation: DhInstalledCoolingService | undefined,
  hasCeilingFan: boolean
) {
  if (typeof zone.isCooled !== 'boolean' || zone.groups.length !== 1 ||
      zone.groups[0].id !== groupId || !zone.id.trim() || !groupId.trim()) {
    throw new Error('Annual DH requires explicit actual installed cooling presence and matching zone/group ownership.');
  }
  if (typeof hasCeilingFan !== 'boolean') throw new Error('Annual DH requires explicit ceiling-fan presence.');
  if (zone.isCooled) {
    // AMB-056: retain both actual devices; fan operation uses the effective mode context.
    if (!installation || (installation.kind !== 'INDEPENDENT_COOLING_ONLY' &&
        installation.kind !== 'REVERSIBLE_SHARED_AIR_WATER_HP_COOLING' &&
        installation.kind !== 'REVERSIBLE_AIR_WATER_HP_COOLING' &&
        installation.kind !== 'REVERSIBLE_AIR_TO_AIR_HP_COOLING') ||
        typeof installation.systemId !== 'string' || !installation.systemId.trim() ||
        installation.zoneId !== zone.id || installation.groupId !== groupId) {
      throw new Error('Installed AC requires an explicitly owned independent cooling-only service or linked reversible shared HP service.');
    }
    if (installation.kind === 'REVERSIBLE_SHARED_AIR_WATER_HP_COOLING' &&
        (![installation.generatorId, installation.generationId, installation.storageAssemblyId]
          .every(value => typeof value === 'string' && value.trim().length > 0) ||
          installation.dependencies?.heating !== 'SAME_SHARED_HEAT_PUMP')) {
      throw new Error('Reversible installed cooling requires named shared heating, generation and tank assembly.');
    }
    // REQ-090: the reversible split names its own air/air generator; heating stays with that machine.
    if (installation.kind === 'REVERSIBLE_AIR_TO_AIR_HP_COOLING' &&
        (![installation.generatorId, installation.generationId]
          .every(value => typeof value === 'string' && value.trim().length > 0) ||
          installation.dependencies?.heating !== 'SAME_AIR_TO_AIR_HEAT_PUMP')) {
      throw new Error('Reversible air/air cooling requires the named generator and generation of the same air/air heat pump.');
    }
    if (installation.kind === 'REVERSIBLE_AIR_WATER_HP_COOLING' &&
        (!installation.generatorId?.trim() || !installation.generationId?.trim() || installation.dependencies?.heating !== 'SAME_AIR_WATER_HEAT_PUMP')) {
      throw new Error('Cooling with water names the generator and the generation of the heat pump that also heats.');
    }
    const independent = installation.kind === 'INDEPENDENT_COOLING_ONLY';
    if (independent && 'generator' in installation) {
      // REQ-088/089: validate physical declaration only; no cooling hour is called in Th-D.
      const product = prepareAirToAirCooling(installation.generator);
      if (product.groupId !== groupId) throw new Error('Independent cooler product must belong to its actual Th-D group.');
    }
    // AMB-064: a cooling dependency such as dehumidification must be declared NONE; it stops with the cooling.
    for (const service of independent
      ? ['heating', 'ventilation', 'recirculation', 'dehumidification', 'recoveredHeat'] as const
      : ['ventilation', 'recirculation', 'dehumidification', 'recoveredHeat'] as const) {
      if (installation.dependencies?.[service] !== 'NONE') {
        throw new Error(`Installed AC requires explicit absence of live ${service} dependencies outside disabled cooling.`);
      }
    }
  } else if (installation !== undefined) {
    throw new Error('Installed cooling service contradicts the declared absence of actual AC.');
  }
  return {
    actual: { zoneId: zone.id, groupId, isCooled: zone.isCooled,
      ...(installation === undefined ? {} : { installation: { ...installation, dependencies: { ...installation.dependencies } } }) },
    effective: { zoneId: zone.id, groupId, isCooled: false as const,
      airConditioning: 'DISABLED' as const, coolingAuthorized: false as const,
      /** §13.5.3.1: invariant for every hour, not an assumed device capacity. */
      coolingPower: watts(0) },
  };
}

/**
 * @source ✅ §8.32.3.1 non-cooled introduction; §13.5.3.1 mandatory Th-D reset.
 * AMB-056: driver-adopted mode-context interpretation, not a printed lifecycle order.
 * Installed equipment remains actual; this selector controls operating eligibility only.
 * When an eligible fan may run is another question: the comfort period in Th-D, a cooling season in Th-C (AMB-049).
 */
export function ceilingFanEligibleInMode(mode: 'Th-C' | 'Th-D', isCooled: boolean): boolean {
  if (typeof isCooled !== 'boolean' || (mode !== 'Th-C' && mode !== 'Th-D')) {
    throw new Error('Ceiling-fan eligibility requires an explicit calculation mode and cooling context.');
  }
  if (mode === 'Th-D' && isCooled) throw new Error('Th-D fan eligibility requires the mandatory effective non-cooled context.');
  return !isCooled;
}
